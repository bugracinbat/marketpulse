import { createServer, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import type { Dataset } from '../shared/market.ts';
import { randomUUID } from 'node:crypto';
import { BidError, datasets, MemoryStore, parseBid } from './store.ts';
import { PostgresStore } from './postgres.ts';
import { connectFanout } from './fanout.ts';
const root = resolve('dist');
const activityRoot=resolve(process.env.ACTIVITY_DIST_DIR??'dist-activity');
const types: Record<string, string> = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const databaseUrl=process.env.DATABASE_URL;
if(process.env.REDIS_URL&&!databaseUrl)throw new Error('REDIS_URL requires DATABASE_URL.');
const store=databaseUrl?new PostgresStore(databaseUrl):new MemoryStore();
if(store instanceof PostgresStore)await store.initialize();
const clients=new Map<ServerResponse,{dataset:Dataset;revision:number}>();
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
        if(state.dataset!==dataset||patch.revision<=state.revision)continue;
        if(state.revision!==patch.baseRevision||!client.write(frame(patch,patch.revision))){clients.delete(client);client.end();}
        else state.revision=patch.revision;
      }
    }
  }catch(error){console.error('Event catch-up failed:',error);}
  finally{draining.delete(dataset);}
}
const fanout=process.env.REDIS_URL?await connectFanout(process.env.REDIS_URL,dataset=>void drain(dataset)):undefined;
const poll=setInterval(()=>{for(const dataset of datasets)void drain(dataset);},1000);
const heartbeat=setInterval(()=>{for(const client of clients.keys())if(!client.write(': heartbeat\n\n')){clients.delete(client);client.end();}},15000);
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
        await store.bid(dataset,{listingId:listing.id,amount:listing.price+5+(counter%5)*5,requestId:randomUUID()});
        void drain(dataset);void fanout?.publish(dataset);
      }
    }
    counter++;
  }catch(error){if(!(error instanceof BidError))console.error('Simulator:',error);}
  finally{simRunning=false;}
},2400);
const json=(res:ServerResponse,status:number,value:unknown)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(value));
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  const url = new URL(req.url ?? '/', 'http://localhost');
  const selection = url.searchParams.get('dataset');
  if (selection && selection !== 'standard' && selection !== 'large' && url.pathname.startsWith('/api/')) { res.writeHead(400).end('Unknown dataset'); return; }
  const dataset: Dataset = selection === 'large' ? 'large' : 'standard';
  if(url.pathname==='/api/bids'&&req.method==='POST'){
    try{
      if(!req.headers['content-type']?.startsWith('application/json'))throw new BidError(415,'Use application/json.');
      let body='';
      for await(const chunk of req.iterator({destroyOnReturn:false})){body+=chunk.toString();if(Buffer.byteLength(body)>4096){req.resume();throw new BidError(413,'Request too large.');}}
      let value:unknown;try{value=JSON.parse(body);}catch{throw new BidError(400,'Invalid JSON.');}
      const result=await store.bid(dataset,parseBid(value));
      void drain(dataset);void fanout?.publish(dataset);
      json(res,result.replayed?200:201,result);
    }catch(error){if(error instanceof BidError)json(res,error.status,{error:error.message});else{console.error('Bid failed:',error);json(res,503,{error:'Bid service unavailable. Retry with the same request ID.'});}}
    return;
  }
  if (req.method !== 'GET') { res.writeHead(405, {Allow:'GET'}).end(); return; }
  if (url.pathname === '/api/snapshot') {
    try{json(res,200,await store.snapshot(dataset));}catch{json(res,503,{error:'Market unavailable.'});}return;
  }
  if (url.pathname === '/api/events') {
    if (clients.size >= 100) { res.writeHead(503).end('Too many connections'); return; }
    let snapshot;try{snapshot=await store.snapshot(dataset);}catch{json(res,503,{error:'Market unavailable.'});return;}
    if(res.destroyed)return;
    res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 2000\n'+frame(snapshot,snapshot.revision));
    if(snapshot.revision<cursors[dataset]){res.end();return;}
    clients.set(res,{dataset,revision:snapshot.revision});
    res.on('close', () => clients.delete(res)); return;
  }
  if (url.pathname.startsWith('/api/')) { res.writeHead(404).end(); return; }
  try {
    const remote=url.pathname.startsWith('/remotes/activity/');
    const staticRoot=remote?activityRoot:root;
    const pathname=remote?url.pathname.slice('/remotes/activity'.length):url.pathname;
    const path = resolve(staticRoot, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(staticRoot + sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(path);
    res.writeHead(200, {'Content-Type':types[extname(path)] ?? 'application/octet-stream',...(remote?{'Cache-Control':pathname.endsWith('/remoteEntry.js')?'no-cache':'public, max-age=3600'}:{})}).end(body);
  } catch { res.writeHead(404).end('Not found. Build the frontend with npm run build or run npm run dev.'); }
});
const port = Number(process.env.PORT ?? 4174);
server.listen(port, '127.0.0.1', () => console.log('MarketPulse API: http://127.0.0.1:' + port));
function shutdown() { clearInterval(timer);clearInterval(poll);clearInterval(heartbeat);fanout?.close();for(const client of clients.keys())client.end();server.close(()=>void store.close()); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
