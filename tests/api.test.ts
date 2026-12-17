import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { isSnapshot } from '../shared/market.ts';
test('HTTP snapshot, real SSE frames and method restrictions', {timeout:12000}, async () => {
  const port=4319;
  const child=spawn(process.execPath,['server/index.ts'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
  const base='http://127.0.0.1:'+port;
  const controller=new AbortController();
  try {
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('server exited');})]);
    const snapshot=await fetch(base+'/api/snapshot');
    assert.equal(snapshot.status,200);
    const value:unknown=await snapshot.json();assert.ok(isSnapshot(value));
    assert.equal((await fetch(base+'/api/snapshot',{method:'POST'})).status,405);
    const stream=await fetch(base+'/api/events',{signal:controller.signal});
    assert.match(stream.headers.get('content-type')??'',/text\/event-stream/);
    const reader=stream.body!.getReader();
    const decoder=new TextDecoder();let raw='';
    while(raw.split('\n\n').filter(frame=>frame.includes('data:')).length<2) {const chunk=await reader.read();assert.equal(chunk.done,false);raw+=decoder.decode(chunk.value,{stream:true});}
    const frames=raw.split('\n\n').flatMap(frame=>frame.split('\n').filter(line=>line.startsWith('data: ')).map(line=>JSON.parse(line.slice(6))));
    assert.ok(isSnapshot(frames[0]));assert.ok(isSnapshot(frames[1]));assert.ok(frames[1].revision>frames[0].revision);
    await reader.cancel();
  } finally {controller.abort();child.kill();await once(child,'exit');}
});
