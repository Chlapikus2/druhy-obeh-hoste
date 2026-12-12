const KEY='guest-catalog.json';
const EMPTY={checkedAt:null,items:[],leads:[]};
const categories=new Set(['Bundy','Mikiny','Trička','Kalhoty','Boty','Outdoor','Oblečení','Doplňky','Bydlení','Elektronika','Knihy a média','Sběratelství','Sport','Ostatní']);
const baseHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; img-src 'self' https://*.vinted.net; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"};
const response=(body,status=200,extra={})=>new Response(body,{status,headers:{...baseHeaders,...extra}});
const json=(value,status=200)=>response(JSON.stringify(value),status,{'Content-Type':'application/json; charset=utf-8'});
const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=250000;
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
function link(raw,rule){
 if(typeof raw!=='string'||raw.length>650||/["'<>\s]/.test(raw))return false;
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&rule.test(u.hostname);}catch{return false;}
}
const text=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[<>\u0000-\u001f]/.test(x);
export function projectCatalog(input){
 if(!input||!Array.isArray(input.items)||!Array.isArray(input.leads)||input.items.length>100||input.leads.length>100||!(input.checkedAt===null||date(input.checkedAt)))throw Error('catalog');
 const numbers=new Set();
 const item=(x,lead)=>{
  if(!x||typeof x.id!=='string'||!/^\d{6,18}(?:-[a-z0-9-]{1,160})?$/.test(x.id)||!categories.has(x.cat)||!text(x.name,100)||!text(x.meta,120)||!text(x.proof,400)||!money(x.price)||x.price<1||!date(x.verifiedAt)||!Array.isArray(x.photos)||!x.photos.length||x.photos.length>20||!x.photos.every(v=>link(v,/^images\d*\.vinted\.net$/)))throw Error('listing');
  const number=x.id.split('-')[0];
  if(numbers.has(number))throw Error('duplicate');
  numbers.add(number);
  const {id,cat,name,meta,proof,price,verifiedAt,photos}=x;
  const shared={id,cat,name,meta,proof,price,verifiedAt,photos};
  if(lead)return {...shared,lead:true};
  const {buyTotal,saleEstimate,saleCosts,soldComparison,comparisonNote}=x;
  const margin=saleEstimate-saleCosts-buyTotal;
  if(![buyTotal,saleEstimate,saleCosts].every(money)||buyTotal<price||margin<500||margin*4<buyTotal||!text(comparisonNote,330)||!link(soldComparison,/^(?:[a-z0-9-]+\.)*(?:aukro\.cz|ebay\.(?:com|de|co\.uk)|grailed\.com|vestiairecollective\.com)$/))throw Error('comparison');
  return {...shared,buyTotal,saleEstimate,saleCosts,soldComparison,comparisonNote,margin};
 };
 return {checkedAt:input.checkedAt,items:input.items.map(x=>item(x,false)),leads:input.leads.map(x=>item(x,true))};
}
const enc=new TextEncoder();
async function matches(raw,digest){
 if(typeof raw!=='string'||raw.length>512||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))return false;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(raw)));
 let valid=0;for(let i=0;i<32;i++)valid|=bytes[i]^parseInt(digest.slice(2*i,2*i+2),16);return valid===0;
}
const COOKIE='__Host-druhy-obeh-host';
const TIME=24*3600;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
async function loginKey(env){return crypto.subtle.importKey('raw',unhex(env.GUEST_PASSWORD_SHA256),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
async function session(req,env){
 const v=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!v||!/^\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(v))return false;
 const [expiry,nonce,sig]=v.split('.');
 const now=Math.floor(Date.now()/1000);
 return +expiry>now&&+expiry<=now+TIME&&await crypto.subtle.verify('HMAC',await loginKey(env),unhex(sig),enc.encode(expiry+'.'+nonce));
}
const cookie=(value,age)=>COOKIE+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
const loginPage=(failed=false)=>response(`<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Druhý oběh · Přihlášení</title><link rel="stylesheet" href="/login.css"><main><p>RUČNÍ VÝBĚR Z DRUHÉ RUKY</p><h1>Druhý oběh</h1><p>Pro vstup do katalogu pro hosty zadej heslo z pozvánky.</p><form method="post" action="/login"><label>Heslo <input type="password" name="password" autocomplete="current-password" maxlength="128" required></label><button>Otevřít katalog</button>${failed?'<p role="alert">Heslo nesedí. Zkus ho znovu.</p>':''}</form></main></html>`,failed?401:200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'});
const sameSitePost=(req,u)=>{
 if(req.method!=='POST')return false;
 const origin=req.headers.get('origin');
 if(origin===u.origin)return true;
 return (!origin||origin==='null')&&req.headers.get('sec-fetch-site')==='same-origin';
};
async function login(req,env,u){
 if(!sameSitePost(req,u))return response('Not found',404);
 if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get('content-type')||''))return loginPage(true);
 const reader=req.body?.getReader();
 if(!reader)return loginPage(true);
 let size=0;let body='';const decoder=new TextDecoder();
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1024){await reader.cancel();return loginPage(true);}body+=decoder.decode(value,{stream:true});}
 const raw=new URLSearchParams(body+decoder.decode()).get('password');
 if(!await matches(raw,env.GUEST_PASSWORD_SHA256))return loginPage(true);
 const prefix=(Math.floor(Date.now()/1000)+TIME)+'.'+hex(crypto.getRandomValues(new Uint8Array(16)));
 const sig=hex(await crypto.subtle.sign('HMAC',await loginKey(env),enc.encode(prefix)));
 return response(null,303,{Location:'/', 'Set-Cookie':cookie(prefix+'.'+sig,TIME)});
}
async function ingest(req,env){
 if(req.method!=='POST')return response('Not found',404);
 const stamp=req.headers.get('x-catalog-timestamp');
 const sig=req.headers.get('x-catalog-signature');
 if(!stamp||!/^\d{10}$/.test(stamp)||Math.abs(Math.floor(Date.now()/1000)-Number(stamp))>300||!sig||!/^[a-f0-9]{64}$/.test(sig))return response('Not found',404);
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return json({error:'json_required'},415);
 const reader=req.body?.getReader();
 if(!reader)return json({error:'missing_body'},400);
 let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>3145728){await reader.cancel();return json({error:'too_large'},413);}chunks.push(value);}
 const raw=new Uint8Array(size);let offset=0;for(const c of chunks){raw.set(c,offset);offset+=c.length;}
 const payload=new TextDecoder('utf-8',{fatal:true}).decode(raw);
 const key=await crypto.subtle.importKey('raw',enc.encode(env.CATALOG_SYNC_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('HMAC',key,unhex(sig),enc.encode(stamp+'.'+payload)))return response('Not found',404);
 let next;try{next=projectCatalog(JSON.parse(payload));}catch{return json({error:'invalid_catalog'},422);}
 const prev=await env.CATALOG.get(KEY);const old=prev?await prev.json():EMPTY;
 if(old.checkedAt&&(!next.checkedAt||Date.parse(old.checkedAt)>Date.parse(next.checkedAt)))return json({error:'stale_catalog'},409);
 await env.CATALOG.put(KEY,JSON.stringify(next));
 return json({checkedAt:next.checkedAt,items:next.items.length,leads:next.leads.length});
}

const REFILL_KEY='refill-request.json';
async function markRefill(storage){
 const {requestedAt,checkedAt}=await refillStatus(storage);
 if(requestedAt&&Date.now()-Date.parse(requestedAt)<30*60e3&&!(Date.parse(checkedAt)>=Date.parse(requestedAt)))return {requestedAt};
 const next={requestedAt:new Date().toISOString()};
 await storage.put(REFILL_KEY,JSON.stringify(next));return next;
}
async function refillStatus(storage){
 const [record,catalog]=await Promise.all([storage.get(REFILL_KEY),storage.get(KEY)]);
 const {requestedAt}=record?await record.json():{requestedAt:null};
 const {checkedAt}=catalog?await catalog.json():EMPTY;
 return {requestedAt,checkedAt};
}

// Edit to change what gets searched: category -> search terms, used in turn.
const SEARCHES={
 'Bundy':['bunda','carhartt bunda','the north face bunda'],
 'Mikiny':['mikina','carhartt mikina','nike mikina'],
 'Trička':['tričko','carhartt tričko','ralph lauren tričko'],
 'Kalhoty':['kalhoty','carhartt kalhoty','levis džíny'],
 'Boty':['boty','salomon boty','new balance boty'],
 'Doplňky':['kabelka','batoh','čepice'],
};
const FOUND_KEY='found.json';
const entities={quot:'"',amp:'&','#x27':"'",'#39':"'",lt:'<',gt:'>'};
export function parseSearch(html,cat,verifiedAt=new Date().toISOString()){
 const found=new Map();
 for(const [tag,id] of html.matchAll(/<img [^>]*data-testid="product-item-id-(\d+)--image--img"[^>]*>/g)){
  const attr=name=>(tag.match(new RegExp(' '+name+'="([^"]*)"'))?.[1]||'').replace(/&(quot|amp|#x27|#39|lt|gt);/g,(_,e)=>entities[e]);
  const m=attr('alt').match(/^(.*?)(?:, značka: ([^,]*))?(?:, stav: ([^,]*))?(?:, velikost: ([^,]*))?, [\d\s.]+ Kč, ([\d\s.]+) Kč$/);
  if(!m)continue;
  const [,title,brand,condition,size,total]=m;
  const lead={id,cat,name:title.trim().slice(0,100),meta:[brand,size,condition].filter(Boolean).join(' · ').slice(0,120)||'Vinted',proof:'Nalezeno automatickým hledáním. Stav ani pravost nikdo neověřil.',price:Math.round(Number(total.replace(/\s/g,''))),verifiedAt,photos:[attr('src')]};
  try{found.set(id,projectCatalog({checkedAt:null,items:[],leads:[lead]}).leads[0]);}catch{/* skip a listing that fails validation */}
 }
 return [...found.values()];
}
async function readFound(storage){const s=await storage.get(FOUND_KEY);return s?await s.json():{leads:[],turns:{},next:0,failed:false};}
// One results page per call. Returns the number of new listings, or null while waiting between calls.
async function searchMore(storage,pick){
 const state=await readFound(storage);
 if(Date.now()<state.next)return state.failed?0:null;
 await storage.put(FOUND_KEY,JSON.stringify({...state,next:Date.now()+5e3}));
 const turns={...state.turns},names=Object.keys(SEARCHES);
 // Without a chosen category, take the categories one after another.
 const cat=Object.hasOwn(SEARCHES,pick)?pick:names[(turns.all=(turns.all??-1)+1)%names.length];
 const turn=turns[cat]??0,terms=SEARCHES[cat],query=terms[turn%terms.length],page=Math.floor(turn/terms.length)%20+1;
 turns[cat]=turn+1;
 let fresh=[];
 try{
  const r=await fetch('https://www.vinted.cz/catalog?search_text='+encodeURIComponent(query)+'&page='+page,{headers:{'User-Agent':'DruhyObeh/1.0','Accept-Language':'cs'},signal:AbortSignal.timeout(15e3)});
  if(r.ok)fresh=parseSearch(await r.text(),cat);
 }catch{/* treated as an empty result below */}
 const ids=new Set(state.leads.map(x=>x.id));
 // A relisted copy (same title and price) counts as already seen.
 const twins=new Set(state.leads.map(x=>x.name+'|'+x.price));
 const added=fresh.filter(x=>{const twin=x.name+'|'+x.price;if(ids.has(x.id)||twins.has(twin))return false;twins.add(twin);return true;});
 // A block or an empty page pauses searching for 30 minutes instead of retrying.
 await storage.put(FOUND_KEY,JSON.stringify({leads:[...state.leads,...added].slice(-300),turns,next:Date.now()+(fresh.length?5e3:30*60e3),failed:!fresh.length}));
 return added.length;
}

export function makeWorker(assets){
 return {async fetch(req,env){
  const u=new URL(req.url);
  if(!env?.CATALOG||!/^[a-f0-9]{64}$/.test(env.GUEST_PASSWORD_SHA256||'')||typeof env.CATALOG_SYNC_KEY!=='string'||env.CATALOG_SYNC_KEY.length<32||env.GUEST_PASSWORD_SHA256===env.CATALOG_SYNC_KEY)return response('Katalog zatím není nastaven.',503);
  try{
   if(u.pathname==='/api/sync')return await ingest(req,env);
   if(u.pathname==='/api/refill'&&req.method==='GET'){
    const stamp=req.headers.get('x-catalog-timestamp'),sig=req.headers.get('x-catalog-signature');
    if(!/^\d{10}$/.test(stamp||'')||Math.abs(Date.now()/1000-Number(stamp))>300||!/^[a-f0-9]{64}$/.test(sig||''))return response('Not found',404);
    const key=await crypto.subtle.importKey('raw',enc.encode(env.CATALOG_SYNC_KEY),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    if(!await crypto.subtle.verify('HMAC',key,unhex(sig),enc.encode('refill-status:v1:'+stamp)))return response('Not found',404);
    return json(await refillStatus(env.CATALOG));
   }
   if(u.pathname==='/login')return await login(req,env,u);
   if(u.pathname==='/login.css'&&req.method==='GET'){
    const a=assets['/login.css'];
    return a?response(Uint8Array.from(atob(a[1]),c=>c.charCodeAt(0)),200,{'Content-Type':a[0]}):response('Not found',404);
   }
   if(!await session(req,env))return u.pathname==='/'&&req.method==='GET'?loginPage():json({error:'login_required'},401);
   if(u.pathname==='/api/refill'&&req.method==='POST'){
    if(!sameSitePost(req,u)||req.headers.get('content-type')!=='application/json')return response('Not found',404);
    let pick;try{pick=JSON.parse((await req.text()).slice(0,200)).cat;}catch{/* no category chosen */}
    const marker=await markRefill(env.CATALOG);
    return json({...marker,found:await searchMore(env.CATALOG,pick)},202);
   }
   if(u.pathname==='/logout'&&sameSitePost(req,u))return response(null,303,{Location:'/', 'Set-Cookie':cookie('',0)});
   if(!['GET','HEAD'].includes(req.method))return response('Method not allowed',405);
   if(u.pathname==='/api/catalog'){
    const state=await env.CATALOG.get(KEY);const data=state?await state.json():EMPTY;
    if(req.method==='HEAD')return response(null,200,{'Content-Type':'application/json'});
    const known=new Set([...data.items,...data.leads].map(x=>x.id.split('-')[0]));
    const leads=[...data.leads,...(await readFound(env.CATALOG)).leads.filter(x=>!known.has(x.id))];
    return json({checkedAt:data.checkedAt,items:data.items.filter(x=>Date.parse(x.verifiedAt)>Date.now()-7*864e5),leads:leads.filter(x=>Date.parse(x.verifiedAt)>Date.now()-2*864e5)});
   }
   const asset=Object.hasOwn(assets,u.pathname==='/'?'/index.html':u.pathname)?assets[u.pathname==='/'?'/index.html':u.pathname]:null;
   if(!asset)return response('Not found',404);
   const [mime,body]=asset;
   return response(req.method==='HEAD'?null:Uint8Array.from(atob(body),c=>c.charCodeAt(0)),200,{'Content-Type':mime});
  }catch{return response('Katalog právě není dostupný.',503);}
 }};
}
