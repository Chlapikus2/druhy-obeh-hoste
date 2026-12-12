'use strict';
const base='https://www.vinted.cz/items/';
const data=[];
// Liked listings are kept here so they survive after they leave the feed.
try{data.push(...JSON.parse(localStorage.getItem('druhy-obeh-hoste-items')||'[]').map(x=>({...x,sold:true,savedArchive:true,date:'Uložený kousek · dostupnost znovu ověř na Vinted'})));}catch{}
const photoFor=x=>x.remotePhotos||[];
const money=new Intl.NumberFormat('cs-CZ',{style:'currency',currency:'CZK',maximumFractionDigits:0});
const $=id=>document.getElementById(id);
let pick='Vše';
try{pick=localStorage.getItem('druhy-obeh-hoste-pick')||'Vše';}catch{}
let category='Vše',fav=new Set(),skips=new Set(),mode='swipe',history=[],frame=0,reacting=false;
try{skips=new Set(JSON.parse(localStorage.getItem('druhy-obeh-hoste-skips')||'[]'));}catch{}
try{fav=new Set(JSON.parse(localStorage.getItem('druhy-obeh-hoste-saved')||'[]'));}catch{}
const itemNumber=id=>id.split('-')[0];
fav=new Set([...fav].filter(id=>typeof id==='string').map(itemNumber));
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function filter(items,{category='Vše',q='',max=null,sold=false,saved=false,sort='pick',fav=new Set()}={}){
 const terms=normalize(q).trim().split(/\s+/).filter(Boolean);
 const result=items.filter(x=>(category==='Vše'||x.cat===category)&&(!x.sold||sold)&&(!saved||fav.has(itemNumber(x.id)))&&(max===null||x.price<=max)&&terms.every(t=>normalize(x.name+' '+x.meta+' '+x.cat).includes(t)));
 return sort==='pick'?result:result.sort((a,b)=>sort==='asc'?a.price-b.price:b.price-a.price);
}
function refresh(){
 const savedView=mode==='liked';
 const items=filter(data,{category:savedView?'Vše':category,q:savedView?'':$('q').value,max:savedView||$('limit').value===''?null:Number($('limit').value),sold:savedView||$('archive').checked,saved:savedView||$('saved').checked,sort:$('sort').value,fav});
 $('count').textContent=items.length+' z '+data.length+' položek';
 $('cards').innerHTML=items.map(x=>`<article class="card">${photoFor(x)[0]?`<button type="button" class="listing-zoom" data-zoom="${x.id}" aria-label="Zvětšit fotku: ${attr(x.name)}"><img class="listing-photo" src="${attr(photoFor(x)[0])}" loading="lazy" alt="Fotka z inzerátu: ${attr(x.name)}"><span aria-hidden="true">⌕</span></button>`:''}<div class="tile" data-cat="${x.cat}"><span>${x.cat}<br><span class="mark">${x.savedArchive?'Dostupnost neověřena':x.sold?'Prodáno':x.daily?'Doložená marže':'K prověření'}</span></span><strong aria-hidden="true">${x.mark}</strong></div><div class="body"><h3>${attr(x.name)}</h3><p class="meta">${attr(x.meta)}</p><p class="price">${money.format(x.price)}</p><p class="source-date">${x.sold?'Cena z inzerátu':'S poplatkem, bez dopravy'} · ${x.date}</p>${dailySummary(x)}<p class="proof">${attr(x.proof)}</p><div class="actions">${listingLinks(x,x.sold?'Otevřít srovnání':'Fotky a cena na Vinted')}<button type="button" data-fav="${x.id}" aria-pressed="${fav.has(itemNumber(x.id))}">${fav.has(itemNumber(x.id))?'Uloženo':'Uložit'}</button>${x.sold?'':`<button type="button" data-calc="${x.id}">Spočítat</button>`}</div></div></article>`).join('')||(savedView?'<p class="empty">Zatím nemáš žádné oblíbené kousky. Srdíčko při procházení je přidá sem.</p>':'<p class="empty">Nic neodpovídá filtrům. Zkus vyšší rozpočet, jinou kategorii nebo zapni prodané kusy pro srovnání.</p>');
}

const attr=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function listingLinks(x,label){
 const url=attr(base+x.id);
 return `<span class="listing-links"><a class="link listing-open" href="${url}" target="_top">${label}</a><button type="button" class="listing-copy">Kopírovat odkaz</button><span class="copy-feedback" role="status"></span></span>`;
}
async function copyListing(button){
 const row=button.closest('.listing-links'),href=row.querySelector('a').href,feedback=row.querySelector('.copy-feedback');
 const input=document.createElement('input');input.type='url';input.readOnly=true;input.value=href;input.setAttribute('aria-label','Odkaz na inzerát');
 let copied=false;
 try{await navigator.clipboard.writeText(href);copied=true;}catch{}
 feedback.replaceChildren(copied?'Odkaz zkopírován.':'Podrž odkaz a zvol Kopírovat.',input);
 if(!copied){input.focus();input.select();}

}
function dailySummary(x){
 if(x.lead)return '<div class="daily-margin"><strong>K prověření</strong><span>Pravost nebo marže nejsou doložené.</span></div>';
 if(!x.daily)return '';
 return `<div class="daily-margin"><strong>Odhad zisku +${money.format(x.margin)}</strong><span>Nákup celkem ${money.format(x.buyTotal)} · odhad prodeje ${money.format(x.saleEstimate)} · další náklady ${money.format(x.saleCosts)}</span><a href="${attr(x.soldComparison)}" rel="noopener noreferrer" target="_blank">Prodaný srovnatelný kus</a><span>${attr(x.comparisonNote)}</span></div>`;
}
const initialListings=[...data];
let batch=[], batchSize=10, feedReady=false, feedBusy=false, feedRevision='', refillState='', lastRefill=0;
function visibleBatch(deck){
 const byId=new Map(deck.map(x=>[itemNumber(x.id),x]));
 batch=batch.filter(id=>byId.has(id));
 if(!batch.length)batch=deck.slice(0,batchSize).map(x=>itemNumber(x.id));
 return batch.map(id=>byId.get(id));
}
async function requestRefill(){
 if(!feedReady||Date.now()-lastRefill<5e3||document.hidden)return;
 lastRefill=Date.now();
 try{
  const response=await fetch('/api/refill',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({cat:pick})});
  if(!response.ok)throw Error('refill');
  const {found}=await response.json();
  refillState=found===0?'Vinted teď nic nového neposlal. Zkusím to znovu později.':'Hledám další nabídky na Vinted, za chvíli se objeví.';
  if(found)void loadDaily();
 }catch{
  refillState='Požadavek se teď nepodařilo odeslat. Web to zkusí znovu.';
 }
 const status=$('refill-status');if(status)status.textContent=refillState;
}
async function loadDaily(){
 if(feedBusy)return;
 feedBusy=true;
 try{
  const response=await fetch('/api/catalog',{cache:'no-store'});if(!response.ok)return;
  const result=await response.json();
  if(result.checkedAt){$('daily-check').textContent='Poslední denní kontrola: '+new Intl.DateTimeFormat('cs-CZ',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Prague'}).format(new Date(result.checkedAt))+' · tipy k prověření jsou označené.';}
  const listings=[...(Array.isArray(result.items)?result.items:[]),...(Array.isArray(result.leads)?result.leads:[])];
  const revision=JSON.stringify(listings);
  if(feedReady&&feedRevision===revision){if(mode==='swipe'&&queue(data).length<=2)void requestRefill();return;}
  if(!feedReady&&!history.length)batch=[];
  feedReady=true;feedRevision=revision;
  lastRefill=0;refillState='';
  const numbers=new Set(listings.map(x=>itemNumber(x.id)));
  const savedBase=initialListings.filter(x=>!numbers.has(itemNumber(x.id)));
  const existing=new Set(savedBase.map(x=>itemNumber(x.id)));
  for(const x of data)if(!numbers.has(itemNumber(x.id))&&!existing.has(itemNumber(x.id))&&fav.has(itemNumber(x.id))){
   existing.add(itemNumber(x.id));
   savedBase.push({...x,sold:true,savedArchive:true,date:'Uložený kousek · dostupnost znovu ověř na Vinted'});
  }
  const next=listings.map(x=>({...x,date:'Denní výběr · '+new Intl.DateTimeFormat('cs-CZ',{dateStyle:'medium',timeZone:'Europe/Prague'}).format(new Date(x.verifiedAt)),sold:false,daily:!x.lead,mark:'DO',remotePhotos:x.photos}));
  data.splice(0,data.length,...next,...savedBase);
  if(mode==='swipe')renderDeck(); else refresh();
 }catch{/* Keep the last known catalog if the request fails. */}finally{feedBusy=false;}
}
function queue(items){
 const skipped=new Set([...skips].filter(id=>typeof id==='string').map(itemNumber)), seen=new Set();
 return items.filter(x=>{
  const id=itemNumber(x.id);
  if(x.sold||(pick!=='Vše'&&x.cat!==pick)||!photoFor(x).length||fav.has(id)||skipped.has(id)||seen.has(id))return false;
  seen.add(id);return true;
 });
}
function chooseFavorite(id,saved){
 const key=itemNumber(id);
 if(saved)fav.add(key);else fav.delete(key);
 storeChoices();
}
function storeChoices(){
 try{localStorage.setItem('druhy-obeh-hoste-saved',JSON.stringify([...fav]));localStorage.setItem('druhy-obeh-hoste-skips',JSON.stringify([...skips]));localStorage.setItem('druhy-obeh-hoste-items',JSON.stringify(data.filter(x=>fav.has(itemNumber(x.id)))));}catch{}
 $('like-count').textContent=fav.size;
}
function showMode(next){
 mode=next;
 for(const key of ['swipe','liked','all']) $('mode-'+key).setAttribute('aria-pressed',String(key===mode));
 $('swipe').hidden=mode!=='swipe';
 $('list-view').hidden=mode==='swipe';
 document.querySelector('.toolbar').hidden=mode!=='all';
 $('list-heading').textContent=mode==='liked'?'Oblíbené':'Nabídky';
 if(mode==='swipe')renderDeck(); else refresh();
}
function renderDeck(){
 if(reacting)return;
 const available=queue(data),deck=visibleBatch(available),x=deck[0];
 if(available.length<=2)void requestRefill();
 $('remaining').textContent='Zbývá v balíčku: '+deck.length;
 $('love').disabled=$('nope').disabled=!x;
 $('undo').disabled=!history.length;
 if(!x){
  $('deck').innerHTML='<div class="sw-card sw-empty"><h2>Balíček je vyčerpaný</h2><p id="refill-status" role="status">Kontroluji další nabídky…</p><p>Oblíbené zůstávají uložené.</p><div class="actions"><button id="restart">Znovu ukázat přeskočené</button></div></div>';
  if(refillState)$('refill-status').textContent=refillState;
  $('restart').disabled=!skips.size;
  $('restart').onclick=()=>{skips.clear();history=[];batch=[];storeChoices();frame=0;renderDeck();};
  return;
 }
 const gallery=photoFor(x);frame=Math.min(Math.max(0,frame),gallery.length-1);
 $('deck').innerHTML=`<article class="sw-card"><div class="sw-photo" id="sw-photo"><img draggable="false" alt="${attr(x.name)}, fotka ${frame+1} z inzerátu" src="${attr(gallery[frame])}"><span class="tag">${x.cat}</span><span class="position">${frame+1} / ${gallery.length}</span><button type="button" class="sw-zoom" data-zoom="${x.id}" data-frame="${frame}" aria-label="Zvětšit fotku"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.8"/><path d="m15 15 5 5m-9.5-12v5m-2.5-2.5h5"/></svg><span>Zvětšit</span></button>${gallery.length>1?`<div class="photo-nav"><button id="prev-photo" type="button" aria-label="Předchozí fotka">‹</button><button id="next-photo" type="button" aria-label="Další fotka">›</button></div>`:''}</div><div class="sw-info"><h2>${attr(x.name)}</h2><p class="meta">${attr(x.meta)}</p><p class="price">${money.format(x.price)}</p><p class="source-date">S poplatkem, bez dopravy · ${x.date}</p>${dailySummary(x)}<p class="proof">${attr(x.proof)}</p>${listingLinks(x,'Otevřít inzerát')}</div></article>`;
 const rotate=(d,id)=>{if(reacting)return;frame=(frame+d+gallery.length)%gallery.length;renderDeck();$(id)?.focus();};
 if(gallery.length>1){$('prev-photo').onclick=()=>rotate(-1,'prev-photo');$('next-photo').onclick=()=>rotate(1,'next-photo');}
 const photo=$('sw-photo');let start=null;
 photo.addEventListener('pointerdown',e=>{if(e.target.closest('button')||e.button!==0)return;start=[e.clientX,e.clientY,e.pointerId];photo.setPointerCapture(e.pointerId);});
 photo.addEventListener('pointerup',e=>{if(!start||start[2]!==e.pointerId)return;const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.25)decide(dx>0?'like':'skip');});
 photo.addEventListener('pointercancel',()=>start=null);
 photo.querySelector('img').addEventListener('error',e=>{e.currentTarget.hidden=true;photo.insertAdjacentHTML('beforeend','<p class="missing-photo">Fotku se nepodařilo načíst. Je v původním inzerátu.</p>');});
}
function decide(action){
 if(reacting)return;
 const x=visibleBatch(queue(data))[0];if(!x)return;
 const card=$('deck').querySelector('.sw-card');
 const photo=card?.querySelector('.sw-photo');
 const like=action==='like';
 const button=$(like?'love':'nope');
 if(like)chooseFavorite(x.id,true);else skips.add(x.id);
 history.push({id:x.id,action});frame=0;storeChoices();
 $('sw-status').textContent=x.name+(like?' je v oblíbených.':' přeskočeno.');
 if(!photo||window.matchMedia('(prefers-reduced-motion: reduce)').matches){renderDeck();return;}

 reacting=true;
 $('undo').disabled=true;
 const fx=document.createElement('div');
 fx.className='sw-reaction';
 fx.setAttribute('aria-hidden','true');
 const dots=like?['♥','✧','♥','·','✦','♥','·']:['×','—','·','×','—','·','×'];
 fx.innerHTML=`<div class="reaction-stamp"><b>${like?'♥':'×'}</b><span>${like?'LÍBÍ':'PŘESKOČENO'}</span></div><div class="reaction-sparks">${dots.map(ch=>`<i>${ch}</i>`).join('')}</div>`;
 photo.append(fx);
 card.classList.add('react-'+action);
 button.classList.add('reaction-button');
 window.setTimeout(()=>{
  reacting=false;
  button.classList.remove('reaction-button');
  if(mode==='swipe'){
   renderDeck();
   $('deck').querySelector('.sw-card')?.classList.add('reaction-arrival');
  }else if(mode==='liked')refresh();
 },340);
}

if(typeof module!=='undefined')module.exports={data,filter,photoFor};
if(typeof document!=='undefined'){
 document.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{category=b.dataset.cat;document.querySelectorAll('button[data-cat]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));refresh();});
 for(const id of ['q','limit','archive','saved','sort'])$(id).addEventListener('input',refresh);
 function calc(){const buy=$('buy'),sell=$('sell'),fee=$('fees');if(buy.value===''||sell.value===''||[buy,sell,fee].some(i=>!i.validity.valid)){$('margin').textContent='Zadej nákupní i prodejní cenu.';return;} const sum=Number(sell.value)-Number(buy.value)-Number(fee.value);$('margin').textContent='Odhad: '+(sum>0?'+':'')+money.format(sum);}
 for(const id of ['buy','sell','fees'])$(id).addEventListener('input',calc);
 $('cards').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return; if(b.dataset.fav){const id=b.dataset.fav;chooseFavorite(id,!fav.has(itemNumber(id))); refresh();const next=document.querySelector('[data-fav="'+id+'"]');(next||$('saved')).focus();} if(b.dataset.calc){const x=data.find(item=>item.id===b.dataset.calc);$('calc-name').textContent=x.name+' · '+money.format(x.price)+' bez dopravy';$('buy').value='';$('sell').value='';$('fees').value=0;calc();$('calc').showModal();}});
 for(const m of ['swipe','liked','all'])$('mode-'+m).onclick=()=>showMode(m);
 $('nope').onclick=()=>decide('skip');$('love').onclick=()=>decide('like');
 $('undo').onclick=()=>{if(reacting)return;const last=history.pop();if(!last)return;if(last.action==='like')chooseFavorite(last.id,false);else skips.delete(last.id);batch=[itemNumber(last.id),...batch.filter(id=>id!==itemNumber(last.id))].slice(0,batchSize);frame=0;storeChoices();renderDeck();$('sw-status').textContent='Poslední volba vrácena.';};
 document.addEventListener('keydown',e=>{if($('photo-dialog').open||mode!=='swipe'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();decide(e.key==='ArrowRight'?'like':'skip');});
 document.addEventListener('click',e=>{const b=e.target.closest('button.listing-copy');if(b)copyListing(b);});
 const showPick=()=>document.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pick===pick)));
 document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{pick=b.dataset.pick;try{localStorage.setItem('druhy-obeh-hoste-pick',pick);}catch{}batch=[];frame=0;lastRefill=0;refillState='';showPick();renderDeck();});
 // A second open tab must not bring back, or overwrite, what was skipped in this one.
 window.addEventListener('storage',()=>{try{skips=new Set(JSON.parse(localStorage.getItem('druhy-obeh-hoste-skips')||'[]'));fav=new Set(JSON.parse(localStorage.getItem('druhy-obeh-hoste-saved')||'[]'));}catch{}$('like-count').textContent=fav.size;if(mode==='swipe')renderDeck();else refresh();});
 installZoom();storeChoices();showPick();showMode('swipe');loadDaily();
 window.setInterval(()=>{if(!document.hidden&&mode==='swipe')void loadDaily();},30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void loadDaily();});
}

function installZoom(){
 const dialog=$('photo-dialog'),stage=$('zoom-stage'),img=$('zoom-image');
 let listing=null,frames=[],index=0,zoom=1,x=0,y=0,focus=null,gesture=null;
 const points=new Map(),clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
 const fitted=()=>{
  const w=stage.clientWidth,h=stage.clientHeight;
  const r=img.naturalWidth&&img.naturalHeight?Math.min(w/img.naturalWidth,h/img.naturalHeight):0;
  return {w,h,iw:r?img.naturalWidth*r:w,ih:r?img.naturalHeight*r:h};
 };
 function draw(){
  const {w,h,iw,ih}=fitted();
  const mx=Math.max(0,(iw*zoom-w)/2),my=Math.max(0,(ih*zoom-h)/2);
  x=clamp(x,-mx,mx);y=clamp(y,-my,my);
  img.style.transform=`translate3d(${x}px,${y}px,0) scale(${zoom})`;
  stage.classList.toggle('is-zoomed',zoom>1);
  $('zoom-reset').textContent=Math.round(zoom*100)+' %';
  $('zoom-out').disabled=zoom<=1;$('zoom-in').disabled=zoom>=4;
 }
 function setZoom(z,ax=0,ay=0){
  const next=clamp(z,1,4),ratio=next/zoom;
  x=ax+(x-ax)*ratio;y=ay+(y-ay)*ratio;zoom=next;
  draw();
 }
 function show(){
  zoom=1;x=y=0;points.clear();gesture=null;
  $('zoom-title').textContent=listing.name;
  img.hidden=false;$('zoom-error').hidden=true;
  img.src=frames[index];img.alt=`${listing.name}, snímek ${index+1}`;
  $('zoom-counter').textContent=`Snímek ${index+1} / ${frames.length}`;
  $('zoom-prev').disabled=index===0;$('zoom-next').disabled=index===frames.length-1;
  draw();
 }
 function open(item,at,opener){
  const list=photoFor(item);if(!list.length||dialog.open)return;
  listing=item;frames=list;index=clamp(at,0,list.length-1);focus=opener;
  dialog.showModal();
  document.body.classList.add('photo-dialog-open');
  show();
 }
 function navigate(by){const next=clamp(index+by,0,frames.length-1);if(next!==index){index=next;show();}}
 document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-zoom]');if(!button||reacting)return;
  const item=data.find(z=>z.id===button.dataset.zoom);
  if(item)open(item,Number(button.dataset.frame||0),button);
 });
 dialog.addEventListener('close',()=>{
  points.clear();gesture=null;img.removeAttribute('src');
  document.body.classList.remove('photo-dialog-open');
  if(focus?.isConnected)focus.focus();
 });
 img.addEventListener('load',draw);
 img.addEventListener('error',()=>{if(dialog.open){img.hidden=true;$('zoom-error').hidden=false;}});
 window.addEventListener('resize',()=>{if(dialog.open)draw();});
 $('zoom-in').onclick=()=>setZoom(Math.min(4,zoom*1.5));
 $('zoom-out').onclick=()=>setZoom(Math.max(1,zoom/1.5));
 $('zoom-reset').onclick=()=>{zoom=1;x=y=0;draw();};
 $('zoom-next').onclick=()=>navigate(1);
 $('zoom-prev').onclick=()=>navigate(-1);
 const relative=(cx,cy)=>{const b=stage.getBoundingClientRect();return [cx-b.left-b.width/2,cy-b.top-b.height/2];};
 stage.addEventListener('dblclick',e=>setZoom(zoom>1?1:2.5,...relative(e.clientX,e.clientY)));
 stage.addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.002),...relative(e.clientX,e.clientY));},{passive:false});
 function anchor(){
  const [a,b]=[...points.values()];
  if(!a){gesture=null;return;}
  if(!b){gesture={count:1,a,x,y};return;}
  const [ax,ay]=relative((a.x+b.x)/2,(a.y+b.y)/2);
  gesture={count:2,ax,ay,dist:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x,y,zoom};
 }
 stage.addEventListener('pointerdown',e=>{
  if(e.button!==0||points.size>=2)return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  stage.setPointerCapture(e.pointerId);anchor();
 });
 stage.addEventListener('pointermove',e=>{
  if(!points.has(e.pointerId)||!gesture)return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const [a,b]=[...points.values()];
  if(gesture.count===1){x=gesture.x+a.x-gesture.a.x;y=gesture.y+a.y-gesture.a.y;}
  else if(b){
   const ratio=(zoom=clamp(gesture.zoom*Math.hypot(a.x-b.x,a.y-b.y)/gesture.dist,1,4))/gesture.zoom;
   const [ax,ay]=relative((a.x+b.x)/2,(a.y+b.y)/2);
   x=ax+(gesture.x-gesture.ax)*ratio;y=ay+(gesture.y-gesture.ay)*ratio;
  }
  draw();
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,e=>{if(points.delete(e.pointerId))anchor();});
 dialog.addEventListener('keydown',e=>{
  if(!['+','=','-','0','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='+'||e.key==='=')setZoom(zoom*1.5);
  else if(e.key==='-')setZoom(zoom/1.5);
  else if(e.key==='0')$('zoom-reset').click();
  else navigate(e.key==='ArrowRight'?1:-1);
 });
}
