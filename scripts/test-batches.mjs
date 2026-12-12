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
