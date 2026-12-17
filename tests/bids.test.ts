import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MemoryStore, BidError, parseBid } from '../server/store.ts';
import { PostgresStore } from '../server/postgres.ts';
import { applyBidPatch } from '../shared/market.ts';
import { connectFanout } from '../server/fanout.ts';
import { Pool } from 'pg';
import { setTimeout as delay } from 'node:timers/promises';

test('invalid bid payloads are rejected',()=>{
  for(const value of [null,{}, {listingId:'MP-1001',amount:120.5,requestId:randomUUID()}, {listingId:'MP-1001',amount:1_000_001,requestId:randomUUID()}])assert.throws(()=>parseBid(value),BidError);
});
test('memory bids reject stale prices, replay safely and isolate datasets',async()=>{
  const store=new MemoryStore();
  const before=await store.snapshot('standard');
  const large=await store.snapshot('large');
  const input={listingId:before.listings[0].id,amount:before.listings[0].price+10,requestId:randomUUID()};
  const first=await store.bid('standard',input);
  const replay=await store.bid('standard',input);
  assert.equal(first.replayed,false);assert.equal(replay.replayed,true);assert.deepEqual(first.patch,replay.patch);
  assert.deepEqual(await store.snapshot('standard'),applyBidPatch(before,first.patch));
  assert.deepEqual(await store.snapshot('large'),large);
  await assert.rejects(store.bid('standard',{...input,requestId:randomUUID()}),{status:409});
  await assert.rejects(store.bid('standard',{...input,amount:input.amount+10}),{status:409});
});
test('PostgreSQL commits one competing bid, persists history and replays on another pool',{skip:!process.env.TEST_DATABASE_URL,timeout:20000},async()=>{
  const a=new PostgresStore(process.env.TEST_DATABASE_URL!);
  const b=new PostgresStore(process.env.TEST_DATABASE_URL!);
  try{
    await Promise.all([a.initialize(),b.initialize()]);
    const before=await a.snapshot('standard');
    const listing=before.listings.find(x=>x.closesAt>Date.now())!;
    assert.ok(listing,'Integration database must contain active synthetic listings');
    const input={listingId:listing.id,amount:listing.price+10,requestId:randomUUID(),actor:'bidder'};
    const other={...input,requestId:randomUUID()};
    const results=await Promise.allSettled([a.bid('standard',input),b.bid('standard',other)]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    const winner=results[0].status==='fulfilled'?input:other;
    const after=await b.snapshot('standard');
    assert.equal(after.listings.find(x=>x.id===listing.id)?.bids,listing.bids+1);
    const replay=await b.bid('standard',winner);
    assert.equal(replay.replayed,true);
    assert.deepEqual(await a.patchesAfter('standard',before.revision),[replay.patch]);
    assert.deepEqual(after,applyBidPatch(before,replay.patch));
    const audit=new Pool({connectionString:process.env.TEST_DATABASE_URL});
    try{const record=await audit.query('SELECT actor FROM bid_events WHERE dataset=$1 AND request_id=$2',['standard',winner.requestId]);assert.equal(record.rows[0].actor,'bidder');}finally{await audit.end();}
    await a.close();
    const restarted=new PostgresStore(process.env.TEST_DATABASE_URL!);
    try{await restarted.initialize();assert.deepEqual(await restarted.snapshot('standard'),after);}finally{await restarted.close();}
  }finally{await Promise.allSettled([a.close(),b.close()]);}
});
test('Redis signals another gateway',{skip:!process.env.TEST_REDIS_URL,timeout:12000},async()=>{
  let received=false;
  const a=await connectFanout(process.env.TEST_REDIS_URL!,()=>{});
  const b=await connectFanout(process.env.TEST_REDIS_URL!,dataset=>{if(dataset==='large')received=true;});
  try{
    for(let i=0;i<30&&!received;i++){await a.publish('large');await delay(100);}
    assert.ok(received,'Redis signal should reach a separate subscriber');
  }finally{a.close();b.close();}
});

test('a committed HTTP bid reaches a second API gateway over SSE',{skip:!process.env.TEST_DATABASE_URL,timeout:20000},async()=>{
  const {spawn}=await import('node:child_process');
  const {once}=await import('node:events');
  const children=[4321,4322].map(port=>spawn(process.execPath,['server/index.ts'],{env:{...process.env,PORT:String(port),DATABASE_URL:process.env.TEST_DATABASE_URL,REDIS_URL:process.env.TEST_REDIS_URL,SIMULATE_BIDS:'0'},stdio:['ignore','pipe','inherit']}));
  const exits=children.map(child=>once(child,'exit'));
  const controller=new AbortController();
  try{
    await Promise.all(children.map((child,i)=>Promise.race([once(child.stdout,'data'),exits[i].then(()=>{throw new Error('Gateway exited');})])));
    const first='http://127.0.0.1:4321';
    const second='http://127.0.0.1:4322';
    const stream=await fetch(second+'/api/events',{signal:controller.signal});
    const reader=stream.body!.getReader();
    const decoder=new TextDecoder();let buffer='';
    async function nextFrame(){
      while(!buffer.includes('\n\n')){const chunk=await reader.read();assert.equal(chunk.done,false);buffer+=decoder.decode(chunk.value,{stream:true});}
      const boundary=buffer.indexOf('\n\n');const frame=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);
      const line=frame.split('\n').find(x=>x.startsWith('data: '));return line?JSON.parse(line.slice(6)):undefined;
    }
    const before=await nextFrame();
    const listing=before.listings[0];
    const response=await fetch(first+'/api/bids',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({listingId:listing.id,amount:listing.price+10,requestId:randomUUID()})});
    assert.equal(response.status,201);
    const {patch}=await response.json();
    assert.deepEqual(await nextFrame(),patch);
    await reader.cancel();
  }finally{controller.abort();for(const child of children)child.kill();await Promise.all(exits);}
});
