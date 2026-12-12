import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
runInNewContext(source+`
const sample=Array.from({length:22},(_,i)=>({id:(100000+i)+'-sample',remotePhotos:['https://images1.vinted.net/sample'],sold:false}));
const selected=()=>visibleBatch(queue(sample)).map(x=>itemNumber(x.id));
assert.deepEqual(selected().join(','),sample.slice(0,10).map(x=>itemNumber(x.id)).join(','));
for(let i=0;i<10;i++){
 assert.equal(selected()[0], itemNumber(sample[i].id));
 if(i%2===0)fav.add(itemNumber(sample[i].id));
 else skips.add(sample[i].id);
}
assert.equal(selected().length,10);
assert.equal(selected()[0],'100010');
assert.equal(fav.size,5);
assert.equal(queue([{...sample[1],id:'100001-new-slug'}]).length,0);
assert.equal(queue([sample[21],sample[21]]).length,1);
for(let i=10;i<22;i++)skips.add(sample[i].id);
assert.equal(selected().length,0);
`,{assert,Intl});
console.log('10 → 10 without recycling or clearing likes; renamed ids skipped');

let posts=0, round=0;
const listing=i=>({id:(200000+i)+'-sample',photos:['https://images1.vinted.net/sample'],verifiedAt:'2026-01-01T00:00:00Z',lead:true});
const fetch=async url=>{
 if(url==='/api/refill'){posts++;return {ok:true,json:async()=>({found:null})};}
 return {ok:true,json:async()=>({checkedAt:null,items:[],leads:[listing(round)]})};
};
await runInNewContext(source+`;(async()=>{
 globalThis.document={hidden:false,getElementById:()=>null};
 renderDeck=()=>{};
 await loadDaily();await requestRefill();await requestRefill();
 assert.equal(posts(),1,'no repeat while waiting');
 nextRound();await loadDaily();
 assert.equal(refillState,'','stale queue message cleared');
 await requestRefill();
 assert.equal(posts(),2,'new catalog allows the next request');
})()`,{assert,Intl,fetch,posts:()=>posts,nextRound:()=>round++});
console.log('A delivered catalog unlocks the next refill request');

await runInNewContext(source+`;
 const two=[['1','Bundy'],['2','Mikiny']].map(([id,cat])=>({id:'30000'+id,cat,remotePhotos:['x'],sold:false}));
 pick='Mikiny';
 assert.equal(queue(two).map(x=>x.id).join(),'300002');
 pick='Vše';
 assert.equal(queue(two).length,2);
`,{assert,Intl});
console.log('Deck shows only the chosen category');
