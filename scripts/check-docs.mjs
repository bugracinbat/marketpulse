import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import console from 'node:console';
const files=['README.md','CHANGELOG.md','CONTRIBUTING.md',...(await readdir('docs')).filter(file=>file.endsWith('.md')).map(file=>'docs/'+file)];
const slug=heading=>heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-');
const errors=[];
let checked=0;
for(const file of files){
  const content=(await readFile(file,'utf8')).replace(/```[\s\S]*?```/g,'');
  for(const match of content.matchAll(/!?\[[^\]]*\]\(([^\s)]+)\)/g)){
    const target=match[1];
    if(/^[a-z][a-z0-9+.-]*:/i.test(target))continue;
    const [path,anchor]=target.split('#');
    const absolute=path?resolve(dirname(file),decodeURIComponent(path)):resolve(file);
    try{
      const info=await stat(absolute);
      if(anchor&&info.isFile()&&absolute.endsWith('.md')){
        const doc=(await readFile(absolute,'utf8')).replace(/```[\s\S]*?```/g,'');
        const headings=[...doc.matchAll(/^#{1,6}\s+(.+)$/gm)].map(m=>slug(m[1]));
        if(!headings.includes(decodeURIComponent(anchor)))throw new Error('missing heading anchor');
      }
      checked++;
    }catch(error){errors.push(file+' -> '+target+': '+error.message);}
  }
}
for(const error of errors)console.error(error);
console.log('Checked '+checked+' local documentation links across '+files.length+' Markdown files.');
if(errors.length)process.exitCode=1;
