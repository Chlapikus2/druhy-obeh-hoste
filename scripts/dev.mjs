// Local preview with in-memory storage: node scripts/dev.mjs, then http://localhost:8787 (password: lokal)
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {makeWorker} from '../worker/catalog.mjs';
const mime={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml'};
const dir=new URL('../dist/',import.meta.url),assets={};
for(const name of await readdir(dir)){const type=mime[name.split('.').at(-1)];if(type)assets['/'+name]=[type,(await readFile(new URL(name,dir))).toString('base64')];}
const store=new Map();
const env={GUEST_PASSWORD_SHA256:createHash('sha256').update('lokal').digest('hex'),CATALOG_SYNC_KEY:randomBytes(32).toString('hex'),CATALOG:{
 async get(k){const v=store.get(k);return v===undefined?null:{json:async()=>JSON.parse(v)};},
 async put(k,v){store.set(k,v);}
}};
const worker=makeWorker(assets);
createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c);
 const out=await worker.fetch(new Request('http://localhost:8787'+req.url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),env);
 res.writeHead(out.status,Object.fromEntries(out.headers));
 res.end(Buffer.from(await out.arrayBuffer()));
}).listen(8787,'127.0.0.1',()=>console.log('http://localhost:8787 (heslo: lokal)'));
