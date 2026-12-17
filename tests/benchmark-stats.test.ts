import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, pool } from '../scripts/benchmark-stats.ts';
test('benchmark reports nearest-rank percentiles and separate expected conflict counts',()=>{
  const result=summarize(Array.from({length:100},(_,i)=>({ms:100-i,status:i%2===0?201:409})),2000);
  assert.deepEqual(result,{samples:100,p50Ms:50,p95Ms:95,p99Ms:99,maxMs:100,elapsedMs:2000,operationsPerSecond:50,statuses:{201:50,409:50}});
  assert.throws(()=>summarize([],100));assert.throws(()=>summarize([{ms:NaN,status:200}],1));
});
test('bounded pool preserves input order and concurrency',async()=>{
  let active=0,max=0;
  const values=await pool(12,3,async index=>{active++;max=Math.max(max,active);await new Promise(resolve=>setTimeout(resolve,2));active--;return index;});
  assert.deepEqual(values,Array.from({length:12},(_,i)=>i));assert.equal(max,3);
  await assert.rejects(pool(2,3,async i=>i));
});
