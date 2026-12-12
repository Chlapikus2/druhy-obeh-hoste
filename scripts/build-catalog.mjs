import {readdir,readFile,writeFile,mkdir} from 'node:fs/promises';
const mime={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2',txt:'text/plain; charset=utf-8'};
const assets={};
async function collect(dir,base=''){
 for(const f of await readdir(dir,{withFileTypes:true})){
  if(f.name==='server'||f.name.startsWith('.'))continue;
  const path=dir+'/'+f.name,url=base+'/'+f.name;
  if(f.isDirectory()){await collect(path,url);continue;}
  const t=mime[f.name.split('.').at(-1)];
  if(t)assets[url]=[t,(await readFile(path)).toString('base64')];
 }
}
await collect('dist');
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/.openai/hosting.json',await readFile('.openai/hosting.json'));
await writeFile('dist/server/index.js',(await readFile('worker/catalog.mjs','utf8'))+'\nexport default makeWorker('+JSON.stringify(assets)+');\n');
