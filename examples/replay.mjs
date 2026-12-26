// Repeat a whole visit, including the drawing desk and its unfinished work.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deskExample,materialize,preview,bytes,blank} from '../lib/world.mjs';

const saved=JSON.parse(readFileSync(new URL('desk.json',import.meta.url),'utf8'));
assert.deepEqual(saved,deskExample());
const first=materialize(saved);
const {next,impact}=preview(first,{base:0,set:{form:'cape',season:'winter'}});
const back=materialize(JSON.parse(JSON.stringify(next.book)));
assert.deepEqual(back.marks,next.marks);
for(const k of Object.keys(next.uploads)){
  const a=next.uploads[k],b=back.uploads[k];
  assert.deepEqual((a.mesh||a).bytes,(b.mesh||b).bytes);
  if(a.tex)assert.deepEqual(a.tex,b.tex);
}
console.log('同じ製図机',first.marks[0].target.object,'移動',impact[0].distance.toFixed(2),'m');
console.log('保存と復元後',back.marks[0].status,back.marks[0].text);

const page=materialize(blank());
const detail=materialize(page.book,page,true);
const counts=Object.fromEntries(Object.entries(page.uploads).map(([k,m])=>[k,(m.mesh||m).size]));
const triangles=Object.values(counts).reduce((a,b)=>a+b);
console.table({
  settingsUTF8:bytes(page.book.recipe),saveUTF8:bytes(page.book),littleL:bytes(page.source),
  deskSaveUTF8:bytes(saved), triangles, vertexBytes:triangles*60,detailVertexBytes:(triangles-counts.plants+detail.uploads.plants.size)*60,
  terrainTextureBytes:page.uploads.ground.tex.byteLength
});
console.log('三角形の内訳',counts);
