import console from 'node:console';
import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
// Count every emitted JS/CSS asset, including entries and standalone preview fallbacks.
const targets=[{root:'dist',name:'Host',js:145,css:15},{root:'dist-activity',name:'Activity remote (including preview)',js:110,css:15}];
for(const target of targets){
  const totals={js:0,css:0};
  for(const file of await readdir(target.root,{recursive:true})){
    const kind=file.endsWith('.js')?'js':file.endsWith('.css')?'css':null;
    if(kind)totals[kind]+=gzipSync(await readFile(join(target.root,file))).byteLength;
  }
  for(const kind of ['js','css']){
    console.log(target.name+' '+kind.toUpperCase()+': '+(totals[kind]/1024).toFixed(2)+' KiB gzip / '+target[kind]+' KiB budget');
    if(totals[kind]===0||totals[kind]>target[kind]*1024)process.exitCode=1;
  }
}
