import console from "node:console";
import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const root='dist/assets';
const limits={js:110*1024,css:15*1024};
const totals={js:0,css:0};
for(const file of await readdir(root)){
  const kind=file.endsWith('.js')?'js':file.endsWith('.css')?'css':null;
  if(kind) totals[kind]+=gzipSync(await readFile(join(root,file))).byteLength;
}
for(const kind of ['js','css']){
  console.log(kind.toUpperCase()+': '+(totals[kind]/1024).toFixed(2)+' KiB gzip / '+limits[kind]/1024+' KiB budget');
  if(totals[kind]===0||totals[kind]>limits[kind])process.exitCode=1;
}
