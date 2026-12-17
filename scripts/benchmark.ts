import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { isSnapshot, isBidPatch, type Snapshot, type BidPatch } from '../shared/market.ts';
import { pool, summarize } from './benchmark-stats.ts';

const db=process.env.BENCH_DATABASE_URL;
const redis=process.env.BENCH_REDIS_URL;
const mode=db?'postgres':'memory';
if(db){
  const url=new URL(db);
  assert.ok(['postgresql:','postgres:'].includes(url.protocol)&&url.hostname==='127.0.0.1'&&url.pathname==='/marketpulse_benchmark','Use only a disposable loopback marketpulse_benchmark database.');
}
if(redis){const url=new URL(redis);assert.ok(db&&url.protocol==='redis:'&&url.hostname==='127.0.0.1','Redis must be disposable and loopback.');}
const faults=process.env.BENCH_FAULTS==='1';
if(faults)assert.ok(db&&redis&&process.env.GITHUB_ACTIONS==='true','Fault injection is reserved for disposable GitHub Actions services.');
const results:Record<string,ReturnType<typeof summarize>>={};
const checks:string[]=[];
const processes: { child:ReturnType<typeof spawn>; exited:Promise<unknown>; url:string; stop:()=>Promise<void> }[]=[];
const aborters=new Set<AbortController>();

async function freePort(){
  const listener=createServer();
  listener.listen(0,'127.0.0.1');await once(listener,'listening');
  const address=listener.address();assert.ok(address&&typeof address!=='string');
  await new Promise<void>((resolve,reject)=>listener.close(error=>error?reject(error):resolve()));
  return address.port;
}
async function eventually<T>(operation:()=>Promise<T>,accept:(value:T)=>boolean,timeout=20000){
  const deadline=performance.now()+timeout;
  while(performance.now()<deadline){
    try{const value=await operation();if(accept(value))return value;}catch{/* Dependency may be starting. */}
    await delay(150);
  }
  throw new Error('Timed out waiting for expected state.');
}
async function startGateway(){
  const port=await freePort();
  const child=spawn(process.execPath,['server/index.ts'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',AUTH_MODE:'demo',AUTH_ORIGIN:'',DATABASE_URL:db??'',REDIS_URL:redis??'',SIMULATE_BIDS:'0',OTEL_EXPORTER_OTLP_ENDPOINT:'',OTEL_EXPORTER_OTLP_TRACES_ENDPOINT:''},stdio:['ignore','ignore','pipe']});
  let diagnostics='';
  child.stderr?.on('data',chunk=>{diagnostics=(diagnostics+String(chunk)).slice(-4000);});
  const exited=once(child,'exit');
  const url='http://127.0.0.1:'+port;
  async function stop(){if(child.exitCode!==null||child.signalCode!==null)return;child.kill('SIGTERM');const watchdog=setTimeout(()=>child.kill('SIGKILL'),12000);try{await exited;}finally{clearTimeout(watchdog);}}
  const gateway={child,exited,url,stop};processes.push(gateway);
  try{await eventually(()=>request(url,'/health/ready'),response=>response.status===200&&(!redis||response.body.redis==='ready'));}
  catch(error){console.error('Gateway startup failed',diagnostics);throw error;}
  return gateway;
}
async function request(base:string,path:string,body?:object){
  const start=performance.now();
  const response=await fetch(base+path,{signal:AbortSignal.timeout(12000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const value=await response.json();
  return {status:response.status,body:value,ms:performance.now()-start};
}
async function scenario(name:string,count:number,concurrency:number,call:(index:number)=>Promise<Awaited<ReturnType<typeof request>>>){
  const start=performance.now();const values=await pool(count,concurrency,call);
  results[name]=summarize(values,performance.now()-start);
  return values;
}
async function snapshot(base:string,dataset='standard'){
  const result=await request(base,'/api/snapshot?dataset='+dataset);
  assert.equal(result.status,200);assert.ok(isSnapshot(result.body));return result.body;
}
const bid=(base:string,listing:Snapshot['listings'][number],amount=listing.price+10,requestId=randomUUID())=>request(base,'/api/bids',{listingId:listing.id,amount,requestId});

async function stream(base:string){
  const controller=new AbortController();aborters.add(controller);
  const start=performance.now();
  const response=await fetch(base+'/api/events',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(45000)])});
  assert.equal(response.status,200);assert.ok(response.body);
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  async function next(){
    for(;;){
      const end=buffer.indexOf('\n\n');
      if(end>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const line=frame.split('\n').find(line=>line.startsWith('data: '));if(line)return JSON.parse(line.slice(6)) as unknown;continue;}
      const chunk=await reader.read();assert.equal(chunk.done,false,'SSE ended before expected frame');buffer+=decoder.decode(chunk.value,{stream:true});assert.ok(buffer.length<2_000_000,'Unexpected SSE buffer size');
    }
  }
  function close(){controller.abort();aborters.delete(controller);}
  const initial=await next();assert.ok(isSnapshot(initial));return {initial,ms:performance.now()-start,next,close};
}
async function expectPatch(client:Awaited<ReturnType<typeof stream>>,patch:BidPatch){
  const value=await client.next();assert.ok(isBidPatch(value));assert.deepEqual(value,patch);
}
function docker(action:'stop'|'start',id:string|undefined){
  assert.ok(faults&&id&&/^[a-f0-9]{12,64}$/.test(id),'Fault injection requires a CI-created service container ID.');
  execFileSync('docker',[action,id],{stdio:'ignore',timeout:20000});
}
try{
  const primary=await startGateway();
  const secondary=db?await startGateway():primary;
  const origin=primary.url,observer=secondary.url;
  const initial=await snapshot(origin);
  assert.equal(initial.listings.length,24);
  for(const dataset of ['standard','large']){
    await snapshot(origin,dataset); // warm up, excluded from measurements
    const values=await scenario('snapshot-'+dataset,60,6,()=>request(origin,'/api/snapshot?dataset='+dataset));
    assert.ok(values.every(value=>value.status===200&&isSnapshot(value.body)&&value.body.listings.length===(dataset==='large'?1200:24)));
  }
  checks.push('120 snapshots: shape, status and listing counts');

  const target=initial.listings[0],ids=Array.from({length:12},()=>randomUUID());
  const competitors=await scenario('same-price-contention',12,12,i=>bid(origin,target,target.price+10,ids[i]));
  const winner=competitors.findIndex(value=>value.status===201);
  assert.ok(winner>=0);assert.equal(competitors.filter(value=>value.status===201).length,1);
  assert.equal(competitors.filter(value=>value.status===409).length,11);
  const replay=await bid(origin,target,target.price+10,ids[winner]);assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);
  assert.deepEqual(replay.body.patch,competitors[winner].body.patch);
  const current=await snapshot(origin);assert.equal(current.listings.find(x=>x.id===target.id)?.bids,target.bids+1);
  checks.push('One winner, eleven conflicts, idempotent replay and one committed increment');

  const independent=await scenario('distinct-listing-bids',12,6,i=>bid(origin,initial.listings[i+1]));
  assert.ok(independent.every(value=>value.status===201&&isBidPatch(value.body.patch)));
  checks.push('Twelve independent commits under bounded concurrency');

  const startStreams=performance.now();
  const subscribers=await pool(8,8,()=>stream(observer));
  results['sse-initial-snapshot']=summarize(subscribers.map(s=>({ms:s.ms,status:200})),performance.now()-startStreams);
  const signalStart=performance.now();
  const event=await bid(origin,initial.listings[13]);
  assert.equal(event.status,201);assert.ok(isBidPatch(event.body.patch));
  const delivery=await Promise.all(subscribers.map(async client=>{await expectPatch(client,event.body.patch);return {ms:performance.now()-signalStart,status:200};}));
  results['sse-bid-observed']=summarize(delivery,performance.now()-signalStart);
  subscribers.forEach(client=>client.close());
  const reconnected=await stream(observer);
  assert.ok(reconnected.initial.revision>=event.body.patch.revision);assert.equal(reconnected.initial.listings.find(x=>x.id===event.body.patch.listing.id)?.price,event.body.patch.listing.price);
  reconnected.close();
  checks.push('Eight subscribers observe committed patch; reconnect obtains current snapshot');

  if(faults){
    const redisId=process.env.BENCH_REDIS_CONTAINER;
    docker('stop',redisId);
    try{
      await eventually(()=>request(observer,'/health/ready'),value=>value.status===200&&value.body.redis==='degraded');
      const client=await stream(observer);
      try{
        const start=performance.now();const committed=await bid(origin,initial.listings[14]);
        assert.equal(committed.status,201);assert.ok(isBidPatch(committed.body.patch));
        await expectPatch(client,committed.body.patch);
        results['redis-outage-poll-delivery']=summarize([{ms:performance.now()-start,status:200}],performance.now()-start);
      }finally{client.close();}
    }finally{docker('start',redisId);}
    await eventually(()=>request(observer,'/health/ready'),value=>value.status===200&&value.body.redis==='ready',30000);
    checks.push('Redis outage: readiness degraded, cross-gateway database polling delivers bid, Redis recovers');

    const pgId=process.env.BENCH_POSTGRES_CONTAINER;
    docker('stop',pgId);
    try{
      await eventually(()=>request(origin,'/health/ready'),value=>value.status===503);
      assert.equal((await request(origin,'/health/live')).status,200);
      assert.equal((await request(origin,'/api/snapshot')).status,503);
    }finally{docker('start',pgId);}
    await eventually(()=>request(origin,'/health/ready'),value=>value.status===200,30000);
    checks.push('PostgreSQL outage: readiness and snapshot fail closed; liveness survives; recovery succeeds');
  }

  if(db){
    const before=await snapshot(origin);
    await primary.stop();
    const restarted=await startGateway();
    assert.deepEqual(await snapshot(restarted.url),before);
    const afterReplay=await bid(restarted.url,target,target.price+10,ids[winner]);
    assert.equal(afterReplay.status,200);assert.equal(afterReplay.body.replayed,true);
    checks.push('Gateway restart preserves committed data and bid idempotency');
  }

  const report={schemaVersion:1,mode,environment:{node:process.version,platform:platform(),release:release(),logicalCpus:cpus().length,cpuModel:cpus()[0]?.model},workload:{snapshotRequestsPerDataset:60,snapshotConcurrency:6,contenders:12,independentBids:12,subscribers:8,faults},results,checks};
  await mkdir('benchmark-results',{recursive:true});
  await writeFile('benchmark-results/'+mode+'.json',JSON.stringify(report,null,2)+'\n');
  const markdown=['## '+mode+' benchmark','','| Scenario | Samples | P50 ms | P95 ms | P99 ms | Max ms | Statuses |','| --- | ---: | ---: | ---: | ---: | ---: | --- |',...Object.entries(results).map(([name,r])=>'| '+name+' | '+r.samples+' | '+r.p50Ms+' | '+r.p95Ms+' | '+r.p99Ms+' | '+r.maxMs+' | '+JSON.stringify(r.statuses)+' |'),'','Checks:',...checks.map(check=>'- '+check),'','Small, closed-loop synthetic workload; not a production capacity or SLO claim.',''].join('\n');
  await writeFile('benchmark-results/'+mode+'.md',markdown);console.log(markdown);
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,markdown);
}finally{
  for(const controller of aborters)controller.abort();
  await Promise.allSettled(processes.map(gateway=>gateway.stop()));
}
