import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { SignJWT } from 'jose';
import { RateLimiter, securityConfig, bidRequestId } from '../server/security.ts';
const secret=()=>randomBytes(32).toString('hex');
const config={AUTH_MODE:'required',AUTH_SESSION_SECRET:secret(),AUTH_VIEWER_KEY:secret(),AUTH_BIDDER_KEY:secret(),AUTH_OPERATOR_KEY:secret()};
async function gateway(port:number,extra:NodeJS.ProcessEnv={}){
  const child=spawn(process.execPath,['server/index.ts'],{env:{...process.env,...config,PORT:String(port),SIMULATE_BIDS:'0',DATABASE_URL:'',REDIS_URL:'',...extra},stdio:['ignore','pipe','inherit']});
  const exit=once(child,'exit');let output='';
  child.stdout.on('data',chunk=>{output+=chunk.toString();});
  await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw new Error('Gateway exited: '+output);})]);
  const base='http://127.0.0.1:'+port;
  return {base,output:()=>output,async stop(){child.kill();await exit;}};
}
async function login(base:string,role:'viewer'|'bidder'|'operator'){
  const response=await fetch(base+'/api/login',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({role,key:config['AUTH_'+role.toUpperCase()+'_KEY' as keyof typeof config]})});
  assert.equal(response.status,200);
  const setCookie=response.headers.get('set-cookie')!;
  assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/SameSite=Strict/);
  return setCookie.split(';')[0];
}
test('auth rejects invalid configuration, rate limiter bounds buckets and role-scoped IDs differ',()=>{
  assert.throws(()=>securityConfig({AUTH_MODE:'required'}),/unique/);
  assert.throws(()=>securityConfig({AUTH_MODE:'typo'}),/AUTH_MODE/);
  assert.throws(()=>securityConfig({...config,AUTH_ORIGIN:'http://marketpulse.example',AUTH_COOKIE_SECURE:'1'}),/HTTPS/);
  assert.notEqual(bidRequestId('bidder','test-id'),bidRequestId('operator','test-id'));
  assert.equal(bidRequestId('demo','test-id'),'test-id');
  const limiter=new RateLimiter(2);
  assert.equal(limiter.take('a',2,1000,1000),0);
  assert.equal(limiter.take('a',2,1000,1001),0);
  assert.equal(limiter.take('a',2,1000,1002),1);
  assert.equal(limiter.take('b',2,1000,1003),0);
  assert.equal(limiter.take('c',2,1000,1004),1);
  assert.equal(limiter.take('c',2,1000,2004),0);
});
test('required mode enforces sessions, origins, roles, idempotency, metrics and safe logging',{timeout:20000},async()=>{
  const g=await gateway(4330);const base=g.base;
  const post=(path:string,body:unknown,cookie?:string,origin=base)=>fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
  const get=(path:string,cookie?:string)=>fetch(base+path,{headers:cookie?{Cookie:cookie}:{}});
  try{
    assert.equal((await get('/health/live')).status,200);
    assert.deepEqual(await (await get('/health/ready')).json(),{status:'ready',store:'memory',redis:'disabled'});
    for(const path of ['/api/snapshot','/api/events','/metrics'])assert.equal((await get(path)).status,401);
    assert.equal((await post('/api/bids',{})).status,401);
    assert.equal((await post('/api/login',{role:'viewer',key:config.AUTH_VIEWER_KEY},undefined,'https://untrusted.example')).status,403);
    assert.equal((await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
    assert.equal((await post('/api/login',{role:'viewer',key:'wrong'})).status,401);
    const viewer=await login(base,'viewer');
    assert.equal((await get('/api/snapshot',viewer)).status,200);
    assert.equal((await get('/metrics',viewer)).status,403);
    assert.equal((await post('/api/bids',{},viewer)).status,403);
    assert.equal((await get('/api/snapshot',viewer+'tampered')).status,401);
    const expired=await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setSubject('viewer').setIssuer('marketpulse').setAudience('marketpulse-browser').setJti(randomUUID()).setIssuedAt().setExpirationTime(Math.floor(Date.now()/1000)-1).sign(new TextEncoder().encode(config.AUTH_SESSION_SECRET));
    assert.equal((await get('/api/snapshot','marketpulse_session='+expired)).status,401);
    const bidder=await login(base,'bidder');
    assert.equal((await post('/api/bids',{oversized:'x'.repeat(5000)},bidder)).status,413);
    assert.equal((await fetch(base+'/api/bids',{method:'POST',headers:{Origin:base,Cookie:bidder,'Content-Type':'text/plain'},body:'{}'})).status,415);
    const response=await get('/api/snapshot',bidder);
    assert.ok(response.headers.get('x-request-id'));assert.match(response.headers.get('content-security-policy')??'',/frame-ancestors 'none'/);
    const snap=await response.json();const listing=snap.listings[0];
    const bid={listingId:listing.id,amount:listing.price+100,requestId:randomUUID()};
    const accepted=await post('/api/bids',bid,bidder);assert.equal(accepted.status,201);
    assert.equal((await post('/api/bids',bid,bidder)).status,200);
    assert.equal((await post('/api/bids',{...bid,amount:bid.amount+1},bidder)).status,409);
    assert.equal((await post('/api/bids',{...bid,amount:bid.amount+1},bidder,'https://untrusted.example')).status,403);
    const operator=await login(base,'operator');
    assert.equal((await post('/api/bids',{...bid,amount:bid.amount+20},operator)).status,201);
    const metrics=await (await get('/metrics',operator)).text();
    assert.match(metrics,/marketpulse_bid_requests_total\{outcome="accepted"\} 2/);
    assert.match(metrics,/marketpulse_bid_requests_total\{outcome="replayed"\} 1/);
    assert.match(metrics,/marketpulse_http_request_duration_seconds_bucket/);
    const stream=await get('/api/events',viewer);
    assert.equal(stream.status,200);
    const reader=stream.body!.getReader();assert.equal((await reader.read()).done,false);
    const logout=await post('/api/logout',{},viewer);assert.match(logout.headers.get('set-cookie')??'',/Max-Age=0/);
    while(!(await reader.read()).done){/* Drain the initial snapshot until closed. */}
    assert.equal((await get('/api/session')).status,200);
    assert.equal((await (await get('/api/session')).json()).role,null);
    const log=g.output();
    assert.match(log,/"event":"bid.audit"/);assert.match(log,/"actor":"bidder"/);
    for(const key of Object.values(config).filter(x=>x.length>20))assert.ok(!log.includes(key));
    assert.ok(!log.includes(bidder));assert.ok(!metrics.includes(bid.requestId));
  }finally{await g.stop();}
});
test('login rate limit is finite and ignores spoofed forwarding headers',{timeout:15000},async()=>{
  const g=await gateway(4331);
  try{
    for(let i=0;i<11;i++){
      const response=await fetch(g.base+'/api/login',{method:'POST',headers:{Origin:g.base,'Content-Type':'application/json','X-Forwarded-For':'192.0.2.'+i},body:JSON.stringify({role:'viewer',key:'wrong'})});
      assert.equal(response.status,i===10?429:401);
      if(i===10)assert.ok(Number(response.headers.get('retry-after'))>0);
    }
  }finally{await g.stop();}
});
test('opt-in OTLP exporter delivers correlated request and bid spans to local receiver',{timeout:20000},async()=>{
  const payloads:string[]=[];
  const collector=createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk.toString();payloads.push(body);res.writeHead(200,{'Content-Type':'application/json'}).end('{}');});
  collector.listen(0,'127.0.0.1');await once(collector,'listening');
  const port=(collector.address() as {port:number}).port;
  let g:Awaited<ReturnType<typeof gateway>>|undefined;
  try{
    g=await gateway(4332,{AUTH_MODE:'demo',OTEL_EXPORTER_OTLP_TRACES_ENDPOINT:'http://127.0.0.1:'+port+'/v1/traces'});
    const response=await fetch(g.base+'/api/bids',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({listingId:'MP-1001',amount:500,requestId:randomUUID()})});
    assert.equal(response.status,201);
  }finally{await g?.stop();collector.close();await once(collector,'close');}
  const spans=payloads.flatMap(payload=>JSON.parse(payload).resourceSpans.flatMap((resource:{scopeSpans:{spans:Record<string,string>[]}[]})=>resource.scopeSpans.flatMap(scope=>scope.spans)));
  const request=spans.find(span=>span.name==='POST /api/bids');
  const bid=spans.find(span=>span.name==='market.bid');
  assert.ok(request);assert.ok(bid);assert.equal(bid.traceId,request.traceId);assert.equal(bid.parentSpanId,request.spanId);
});
