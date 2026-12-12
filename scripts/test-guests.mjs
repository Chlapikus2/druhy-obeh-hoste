import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {makeWorker,projectCatalog} from '../worker/catalog.mjs';
const store=new Map();
const hash=v=>createHash('sha256').update(v).digest('hex');
const env={GUEST_PASSWORD_SHA256:hash('test-guest-long'),CATALOG_SYNC_KEY:'test-sync-key-32-chars-123456789ab',CATALOG:{
 async get(k){const v=store.get(k);return v===undefined?null:{json:async()=>JSON.parse(v)};},
 async put(k,v){store.set(k,v);}
}};
const worker=makeWorker({'/index.html':['text/html',btoa('Catalog')],'/app.js':['application/javascript',btoa('example')]});
const request=(path,opts,settings=env)=>worker.fetch(new Request('https://guest.example'+path,opts),settings);
const login=password=>request('/login',{method:'POST',headers:{origin:'https://guest.example','content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password})});
const policyPost=(origin,site)=>request('/login',{method:'POST',headers:{...(origin===undefined?{}:{origin}),'sec-fetch-site':site,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({password:'test-guest-long'})});
assert.equal((await policyPost('null','same-origin')).status,303);
assert.equal((await policyPost(undefined,'same-origin')).status,303);
assert.equal((await policyPost('null','cross-site')).status,404);
assert.equal((await policyPost('https://unrelated.example','same-origin')).status,404);
const signed=await login('test-guest-long');
assert.equal(signed.status,303);
const savedCookie=signed.headers.get('Set-Cookie');
assert.match(savedCookie,/Secure; HttpOnly; SameSite=Strict/);
const guest={cookie:savedCookie.split(';')[0]};
const sync=(body)=>{const stamp=String(Math.floor(Date.now()/1000));return {'x-catalog-timestamp':stamp,'x-catalog-signature':createHmac('sha256',env.CATALOG_SYNC_KEY).update(stamp+'.'+body).digest('hex'),'content-type':'application/json'};};
const now=new Date().toISOString();
const fixture={checkedAt:now,items:[],leads:[{id:'123456-example',cat:'Oblečení',name:"Levi's",meta:'M · černá',proof:'Neověřeno.',price:402,verifiedAt:now,photos:['https://images1.vinted.net/fake.webp'],privateNote:'should never leave'}],favorites:['private'],secret:'private'};
assert.equal((await request('/',{},{})).status,503);
assert.equal((await login('wrong')).status,401);
assert.match(await (await request('/')).text(), /name="password"/);
for(const p of ['/app.js','/api/catalog','/api/favorites'])assert.equal((await request(p)).status,401);
assert.equal((await request('/api/catalog',{headers:{cookie:guest.cookie+'justwrong'}})).status,401);
assert.equal((await request('/',{headers:guest})).status,200);
assert.equal((await request('/api/favorites',{headers:guest})).status,404);
assert.equal((await request('/data.json',{headers:guest})).status,404);
assert.equal((await request('/api/catalog',{method:'POST',headers:guest,body:'{}'})).status,405);
assert.equal((await request('/api/sync',{method:'POST',headers:{...guest,'content-type':'application/json'},body:JSON.stringify(fixture)})).status,404);
assert.equal((await request('/api/sync',{method:'POST',headers:sync(JSON.stringify(fixture)),body:JSON.stringify(fixture)})).status,200);
assert.equal((await request('/api/catalog',{headers:sync(JSON.stringify(fixture))})).status,401);
assert.equal((await request('/logout',{method:'POST',headers:{...guest,origin:'https://guest.example'}})).status,303);
const result=await request('/api/catalog',{headers:guest});
assert.equal(result.headers.get('Cache-Control'),'private, no-store');
assert.deepEqual(await result.json(),projectCatalog(fixture));
assert.equal(projectCatalog(fixture).leads[0].privateNote,undefined);
assert.equal(projectCatalog(fixture).favorites,undefined);
assert.equal((await request('/api/sync',{method:'POST',headers:sync(JSON.stringify({...fixture,checkedAt:null})),body:JSON.stringify({...fixture,checkedAt:null})})).status,409);
assert.throws(()=>projectCatalog({...fixture,leads:[{...fixture.leads[0],photos:['https://images1.vinted.net.attacker.example/test.webp']}]}));
console.log('Guest auth, isolated writes, read-only catalog and data minimization verified');

const many=Array.from({length:20},(_,i)=>'https://images1.vinted.net/photo-'+i+'.webp');
assert.equal(projectCatalog({...fixture,leads:[{...fixture.leads[0],photos:many}]}).leads[0].photos.length,20);
assert.throws(()=>projectCatalog({...fixture,leads:[{...fixture.leads[0],photos:[...many,'https://images1.vinted.net/extra.webp']}]}));

assert.equal(projectCatalog({...fixture,leads:[{...fixture.leads[0],cat:'Elektronika'}]}).leads[0].cat,'Elektronika');
