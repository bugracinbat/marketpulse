import { createServer, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import type { Dataset } from '../shared/market.ts';
import { randomUUID } from 'node:crypto';
import { BidError, datasets, MemoryStore, parseBid } from './store.ts';
import { PostgresStore } from './postgres.ts';
import { connectFanout } from './fanout.ts';
import { securityConfig, securityHeaders, RateLimiter, readJson, bidRequestId, canBid, type Session } from './security.ts';
import { beginRequest, closeTelemetry, countBid, log, renderMetrics, tracer } from './telemetry.ts';
const root = resolve('dist');
const activityRoot=resolve(process.env.ACTIVITY_DIST_DIR??'dist-activity');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const port = Number(process.env.PORT ?? 4174);
const host = process.env.HOST ?? '127.0.0.1';
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer from 1 to 65535.');
if(!['127.0.0.1','0.0.0.0'].includes(host))throw new Error('HOST must be 127.0.0.1 or 0.0.0.0.');
const security=securityConfig();
if(host==='0.0.0.0'&&!security.required&&process.env.ALLOW_INSECURE_DEMO_BIND!=='1')throw new Error('Non-loopback demo binding requires explicit ALLOW_INSECURE_DEMO_BIND=1.');
if(host==='0.0.0.0'&&security.required&&!process.env.AUTH_ORIGIN)throw new Error('Non-loopback protected binding requires AUTH_ORIGIN.');
const limiter=new RateLimiter();
const remoteOrigin=process.env.ACTIVITY_TRUSTED_ORIGIN;
if(remoteOrigin){const parsed=new URL(remoteOrigin);if(parsed.origin!==remoteOrigin||parsed.protocol!=='https:')throw new Error('ACTIVITY_TRUSTED_ORIGIN must be an exact HTTPS origin.');}
const databaseUrl=process.env.DATABASE_URL;
if(process.env.REDIS_URL&&!databaseUrl)throw new Error('REDIS_URL requires DATABASE_URL.');
const store=databaseUrl?new PostgresStore(databaseUrl):new MemoryStore();
if(store instanceof PostgresStore)await store.initialize();
const clients=new Map<ServerResponse,{dataset:Dataset;revision:number;session:Session}>();
let pendingStreams=0;
const cursors={standard:(await store.snapshot('standard')).revision,large:(await store.snapshot('large')).revision};
const draining=new Set<Dataset>();
const frame=(value:unknown,revision:number)=>'id: '+revision+'\ndata: '+JSON.stringify(value)+'\n\n';
async function drain(dataset:Dataset){
  if(draining.has(dataset))return;
  draining.add(dataset);
  try{
    const patches=await store.patchesAfter(dataset,cursors[dataset]);
    for(const patch of patches){
      if(patch.baseRevision!==cursors[dataset]){
        for(const [client,state] of clients)if(state.dataset===dataset){clients.delete(client);client.end();}
        cursors[dataset]=(await store.snapshot(dataset)).revision;
        break;
      }
      cursors[dataset]=patch.revision;
      for(const [client,state] of clients){
        if(state.session.expiresAt<=Date.now()){clients.delete(client);client.end();continue;}
        if(state.dataset!==dataset||patch.revision<=state.revision)continue;
        if(state.revision!==patch.baseRevision||!client.write(frame(patch,patch.revision))){clients.delete(client);client.end();}
        else state.revision=patch.revision;
      }
    }
  }catch(error){log('event.catchup_failed',{dataset,errorType:error instanceof Error?error.name:'unknown'});}
  finally{draining.delete(dataset);}
}
const fanout=process.env.REDIS_URL?await connectFanout(process.env.REDIS_URL,dataset=>void drain(dataset)):undefined;
const poll=setInterval(()=>{for(const dataset of datasets)void drain(dataset);},1000);
const heartbeat=setInterval(()=>{for(const [client,state] of clients)if(state.session.expiresAt<=Date.now()||!client.write(': heartbeat\n\n')){clients.delete(client);client.end();}},15000);
const simulate=process.env.SIMULATE_BIDS==='1'||(!databaseUrl&&process.env.SIMULATE_BIDS!=='0');
let counter=0;
let simRunning=false;
const timer=setInterval(async()=>{
  if(!simulate||simRunning)return;
  simRunning=true;
  try{
    for(const dataset of datasets){
      const snapshot=await store.snapshot(dataset);
      const listing=snapshot.listings[counter%snapshot.listings.length];
      if(listing.closesAt>Date.now()&&listing.price<=999975){
        await store.bid(dataset,{listingId:listing.id,amount:listing.price+5+(counter%5)*5,requestId:randomUUID(),actor:"simulator"});
        void drain(dataset);void fanout?.publish(dataset);
      }
    }
    counter++;
  }catch(error){if(!(error instanceof BidError))log('simulator.failed',{errorType:error instanceof Error?error.name:'unknown'});}
  finally{simRunning=false;}
},2400);
const json=(res:ServerResponse,status:number,value:unknown)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(value));
const server = createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:16384},async (req, res) => {
  securityHeaders(res,remoteOrigin);
  let url:URL;
  try{url=new URL(req.url??'/','http://localhost');}catch{json(res,400,{error:'Invalid request URL.'});return;}
  const request=beginRequest(req,res,url.pathname);
  await request.run(async()=>{
    try{
      const path=url.pathname;
      const api=path.startsWith('/api/');
      const rate=(group:string,limit:number,key:string)=>{
        const retry=limiter.take(group+':'+key,limit,60000);
        if(retry){res.setHeader('Retry-After',retry);throw new BidError(429,'Too many requests. Try again later.');}
      };
      const ip=req.socket.remoteAddress??'unknown';
      if(path==='/health/live'||path==='/health/ready'){
        if(req.method!=='GET'){res.setHeader('Allow','GET');throw new BidError(405,'Method not allowed.');}
        if(path==='/health/live'){json(res,200,{status:'ok'});return;}
        try{await store.health();json(res,200,{status:fanout&&!fanout.ready()?'degraded':'ready',store:databaseUrl?'postgres':'memory',redis:fanout?(fanout.ready()?'ready':'degraded'):'disabled'});}
        catch{json(res,503,{status:'unavailable',store:'unavailable'});}
        return;
      }
      if(api||path==='/metrics'){
        const post=path==='/api/login'||path==='/api/logout'||path==='/api/bids';
        if(req.method!==(post?'POST':'GET')){res.setHeader('Allow',post?'POST':'GET');throw new BidError(405,'Method not allowed.');}
        if(post)security.checkOrigin(req);
        // Never trust forwarded address headers. A reverse proxy must supply its own edge limits.
        rate(path==='/api/login'?'login':path==='/api/bids'?'bid':'read',path==='/api/login'?10:path==='/api/bids'?60:300,ip);
        if(path==='/api/login'){
          const value=await readJson(req) as {role?:unknown;key?:unknown}|null;
          try{const session=await security.login(value?.role,value?.key,res);log('auth.login',{requestId:request.id,role:session.role,outcome:'accepted'});json(res,200,{required:true,role:session.role,expiresAt:session.expiresAt});}
          catch(error){log('auth.login',{requestId:request.id,outcome:'rejected'});throw error;}
          return;
        }
        const session=await security.authenticate(req);
        if(path==='/api/session'){json(res,200,{required:security.required,role:session?.role??null,expiresAt:session&&Number.isFinite(session.expiresAt)?session.expiresAt:null});return;}
        if(path==='/api/logout'){
          security.logout(res);
          if(session&&session.role!=='demo')for(const [client,state] of clients)if(state.session.id===session.id){clients.delete(client);client.end();}
          log('auth.logout',{requestId:request.id,role:session?.role??'anonymous'});json(res,200,{ok:true});return;
        }
        if(!session)throw new BidError(401,'Sign in required.');
        if(path==='/metrics'){
          if(session.role!=='operator'&&session.role!=='demo')throw new BidError(403,'Operator access required.');
          res.writeHead(200,{'Content-Type':'text/plain; version=0.0.4; charset=utf-8','Cache-Control':'no-store'}).end(renderMetrics(clients.size));return;
        }
        const selection=url.searchParams.get('dataset');
        if(selection&&selection!=='standard'&&selection!=='large')throw new BidError(400,'Unknown dataset.');
        const dataset:Dataset=selection==='large'?'large':'standard';
        if(path==='/api/bids'){
          if(!canBid(session))throw new BidError(403,'Bidder or operator access required.');
          const parsed=parseBid(await readJson(req));
          const span=tracer.startSpan('market.bid',{attributes:{'market.dataset':dataset}});
          try{
            const result=await store.bid(dataset,{...parsed,requestId:bidRequestId(session.role,parsed.requestId),actor:session.role});
            countBid(result.replayed?'replayed':'accepted');
            log('bid.audit',{requestId:request.id,actor:session.role,dataset,listingId:parsed.listingId,revision:result.patch.revision,outcome:result.replayed?'replayed':'accepted'});
            void drain(dataset);void fanout?.publish(dataset);
            json(res,result.replayed?200:201,result);
          }catch(error){span.setAttribute('market.bid.rejected',true);throw error;}
          finally{span.end();}
          return;
        }
        if(path==='/api/snapshot'){json(res,200,await store.snapshot(dataset));return;}
        if(path==='/api/events'){
          if(clients.size+pendingStreams>=100)throw new BidError(503,'Too many connections.');
          pendingStreams++;
          let snapshot;
          try{snapshot=await store.snapshot(dataset);}finally{pendingStreams--;}
          if(res.destroyed)return;
          if(session.expiresAt<=Date.now())throw new BidError(401,'Session expired.');
          res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
          res.write('retry: 2000\n'+frame(snapshot,snapshot.revision));
          request.finish(); // Measure handshake, not the duration of a long-lived stream.
          if(snapshot.revision<cursors[dataset]){res.end();return;}
          clients.set(res,{dataset,revision:snapshot.revision,session});
          const expiry=Number.isFinite(session.expiresAt)?setTimeout(()=>res.end(),Math.max(0,session.expiresAt-Date.now())):undefined;
          res.once('close',()=>{clearTimeout(expiry);clients.delete(res);});return;
        }
        throw new BidError(404,'Unknown API route.');
      }
      if(req.method!=='GET'){res.setHeader('Allow','GET');throw new BidError(405,'Method not allowed.');}
      try {
        const remote=url.pathname.startsWith('/remotes/activity/');
        const staticRoot=remote?activityRoot:root;
        const pathname=remote?url.pathname.slice('/remotes/activity'.length):url.pathname;
        const path = resolve(staticRoot, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
        if (!path.startsWith(staticRoot + sep)) { res.writeHead(403).end(); return; }
        const body = await readFile(path);
        res.writeHead(200, {'Content-Type':types[extname(path)] ?? 'application/octet-stream',...(remote?{'Cache-Control':pathname.endsWith('/remoteEntry.js')?'no-cache':'public, max-age=3600'}:{})}).end(body);
      } catch { res.writeHead(404).end('Not found. Build the frontend with npm run build or run npm run dev.'); }
    }catch(error){
      if(url.pathname==='/api/bids'){countBid('rejected');log('bid.audit',{requestId:request.id,outcome:'rejected',status:error instanceof BidError?error.status:503});}
      if(res.headersSent){res.end();return;}
      if(error instanceof BidError)json(res,error.status,{error:error.message,requestId:request.id});
      else{log('http.error',{requestId:request.id,errorType:error instanceof Error?error.name:'unknown'});json(res,503,{error:'Service unavailable. Retry a bid with the same request ID.',requestId:request.id});}
    }
  });
});
server.listen(port, host, () => console.log('MarketPulse API: http://' + host + ':' + port));
let stopping=false;
function shutdown() {
  if(stopping)return;
  stopping=true;
  const deadline=setTimeout(()=>process.exit(1),10000);
  deadline.unref();
  clearInterval(timer);clearInterval(poll);clearInterval(heartbeat);
  for(const client of clients.keys())client.end();
  server.close(()=>{
    fanout?.close();
    void Promise.allSettled([store.close(),closeTelemetry()]).then(()=>clearTimeout(deadline));
  });
}
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
