import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blank,materialize,deskExample,propose} from '../lib/world.mjs';
import {Mesh} from '../lib/geometry.mjs';
import {contactMap,meadowMesh} from '../ui/meadow.mjs';
import {buildInterior,roomFinish} from '../lib/interior.mjs';
import {Painter} from '../ui/render.mjs';

test('finish occupies the spare byte and never changes a hinged material tag',()=>{
  const m=new Mesh(1);
  for(const finish of [[4,5,7],19])m.tri([1,2,3],[4,5,6],[3,1,4],0x123456,31,finish);
  assert.equal(m.bytes.length,120);
  for(let i=0;i<6;i++){
    assert.deepEqual([...m.bytes.slice(i*20+15,(i+1)*20)],[[4,5,7,19,19,19][i],18,52,86,31]);
  }
});

test('both renderings reuse the live book, anchors, geometry and camera-independent caches',()=>{
  const world=materialize(deskExample());
  const book=structuredClone(world.book),marks=structuredClone(world.marks);
  const source=world.source,island=world.island,props=world.props;
  // Use the real mode selector without a browser. The separate browser check
  // validates the interleaved data, uniforms and rendered pixels with WebGL.
  const painter=Object.create(Painter.prototype);
  painter.models=new Map();painter.atlasReady=true;painter.realistic=false;
  painter.set=(name,mesh)=>painter.models.set(name,{count:3*mesh.size});
  for(const [key,mesh] of Object.entries(world.uploads))painter.set(key,mesh.mesh??mesh);
  painter.setStyle(false,world);
  const low=painter.triangles;
  painter.setStyle(true,world);
  const high=painter.triangles;
  assert.ok(high>low);
  const snapshot=new Map(painter.models);
  painter.set=()=>assert.fail('unexpected rebuild');
  for(let i=0;i<10;i++){
    painter.setStyle(!!(i%2),world);
    assert.equal(painter.triangles,i%2?high:low);
    for(const [k,mesh] of snapshot)assert.equal(painter.models.get(k),mesh);
  }
  assert.equal(world.island,island);assert.equal(world.props,props);
  assert.equal(world.source,source);assert.deepEqual(world.book,book);assert.deepEqual(world.marks,marks);
  assert.ok(world.marks[0].point);
});

test('grass stays by the road, clear of rooms and off the snow on a freehand island',()=>{
  const world=materialize(blank({form:'sketch',ink:[[-34,14],[-8,-14],[34,9]]}));
  const {island,props}=world,grass=meadowMesh(world);
  assert.ok(grass.size>0&&grass.size<240000);
  assert.deepEqual(meadowMesh(world).bytes,grass.bytes);
  assert.ok(meadowMesh(world,false).size<grass.size);
  for(let i=0;i<grass.size;i+=2){
    const j=i*15,f=grass.floats;
    const x=(f[j]+f[j+5])*.5,z=(f[j+2]+f[j+7])*.5;
    assert.ok(island.road(x,z)>.939);
    assert.ok(island.height(x,z)>.679);
    for(const r of props.rooms)assert.ok(Math.hypot(x-r.x,z-r.z)>1.9);
    const coat=grass.bytes[i*60+15];
    assert.ok(coat>=16&&coat<32);
  }
  const snow=materialize(propose(world.book,{base:0,set:{season:'winter'}}),world);
  assert.equal(meadowMesh(snow).size,0);
  assert.equal(meadowMesh(snow,false).size,0);
  assert.equal(snow.island,island);
  const {n,pixels}=contactMap(world);
  const h=props.homes[0],coord=a=>Math.floor(n*(a/136+.5));
  assert.ok(pixels[coord(h.x)+coord(h.z)*n]<200);
  assert.equal(pixels[0],255);
});

test('atelier materials survive a context rebuild, including both faces of the moving door',()=>{
  const w=materialize(blank()),west=w.props.rooms.find(r=>r.key==='west');
  const {mesh,blocks}=buildInterior(west),a=mesh.bytes;
  const coats=new Set();
  for(let i=0;i<a.length;i+=60)if(a[i+19]===6)coats.add(a[i+15]);
  for(const k of ['GOUACHE','CANVAS','STUDIO_TABLE','GLAZE','PLASTER'])assert.ok(coats.has(roomFinish[k]),k);
  const again=buildInterior(materialize(w.book).props.rooms.find(r=>r.key==='west'));
  assert.deepEqual(again.mesh.bytes,a);
  assert.deepEqual(again.blocks,blocks);
  for(const b of [a,w.uploads.houses.bytes]){
    let knob=false;
    for(let i=19;i<b.length;i+=60)if(b[i]===west.index*16+8+7)knob=true;
    assert.ok(knob);
  }
});
