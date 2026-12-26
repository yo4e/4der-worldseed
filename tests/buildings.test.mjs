import test from 'node:test';
import assert from 'node:assert/strict';
import { recipe } from '../lib/recipe.mjs';
import { generateIsland } from '../lib/island.mjs';
import { buildings, drawBuildings, buildingLimits } from '../lib/buildings.mjs';
import { Mesh } from '../lib/geometry.mjs';
import { compile, littleParts, tintLittle, previewLittle } from '../lib/little.mjs';
import { bind, resolve } from '../lib/anchor.mjs';
import { skyObject } from '../lib/sky.mjs';

const base = recipe();
const island = generateIsland(base);
const source = buildings(island,base);
const draw = text => {
  const fixed = new Mesh(20000), rotor = new Mesh(1000);
  const info = drawBuildings(fixed,rotor,text);
  return {fixed,rotor,info};
};
const near = (x,y) => assert.ok(Math.abs(x-y) < .0001, x + ' ≠ ' + y);
function part(text, id) {
  return littleParts(text,'workshop').find(p => p.object === id);
}

test('all landmarks, roofs and seasons produce real, bounded Little L worlds', () => {
  for (const landmark of ['mill','beacon','observatory']) {
    for (const roof of ['clay','blue','wood']) {
      for (const season of ['spring','summer','autumn','winter']) {
        const options = recipe({landmark,roof,season});
        const ll = buildings(island,options);
        const scene = compile(ll);
        assert.ok(scene.bytes < 24000);
        assert.equal(scene.animated, true);
        assert.equal(ll.includes('box snow '), season === 'winter');
        const {info,fixed,rotor} = draw(ll);
        assert.equal(info.homes.length,3);
        assert.deepEqual(info.warnings,[]);
        assert.equal(info.triangles,fixed.size+rotor.size);
        assert.ok(info.triangles > 10000 && info.triangles < buildingLimits.triangles);
        assert.equal(info.rotorTriangles,rotor.size);
        assert.equal(Boolean(rotor.size),landmark==='mill');
        assert.equal(info.spin,landmark==='mill'?-14:0);
        assert.equal(Boolean(info.pivot),landmark==='mill');
      }
    }
  }
});

test('same input gives identical source and triangle bytes, and all optional props fit', () => {
  const a=draw(source), b=draw(buildings(generateIsland(base),base));
  assert.deepEqual(a.fixed.bytes,b.fixed.bytes);
  assert.deepEqual(a.rotor.bytes,b.rotor.bytes);
  assert.equal(buildings(island,base),source);
  for (const extra of ['airship','whale','orrery']) {
    const withExtra=draw(source+skyObject(island,{extra}));
    assert.ok(withExtra.info.triangles>a.info.triangles);
  }
});

test('rotating blades clear the door camera, stay in their own mesh and retain their pivot', () => {
  const {rotor,info:{pivot}} = draw(source);
  near(pivot[0],island.sites.hill.x);
  near(pivot[1],island.sites.hill.y + 6.69);
  near(pivot[2],island.sites.hill.z + 2.25);
  for (let i=0;i<rotor.size*3*5;i+=5) {
    const x=rotor.floats[i]-pivot[0],y=rotor.floats[i+1]-pivot[1];
    assert.ok(6.69-Math.hypot(x,y)>1.66);
  }
  const hidden=previewLittle(source,{base:0,ops:[{op:'add',path:'',code:'edit hill/rotor hide'}]});
  const stopped=draw(hidden.source);
  assert.equal(stopped.info.pivot,null);
  assert.equal(stopped.rotor.size,0);
});

test('the deck and two boats fit the generated port, and the bench faces the garden', () => {
  const {port,garden}=island.sites;
  const {pier}=draw(source).info;
  near(pier.y,port.y+.12);
  near(pier.x,port.x);
  near(pier.halfWidth,1.3);
  near(pier.maxZ,port.z+7.9755);
  near(pier.minZ,port.z-.5955);
  for (const name of ['portside','starboard']) {
    const [x,,z]=part(source,'port/'+name+'/mast').path[0];
    assert.ok(island.height(x,z)<0);
    assert.ok(Math.abs(x-port.x)>pier.halfWidth);
  }
  const [x,,z]=part(source,'garden/bench/seat').path[0];
  near(x,garden.x); near(z,garden.z+3);
});

test('native tint, moving a home, changing a landmark and deleting a deck reach the mesh and anchors', () => {
  const id='village/west/door';
  const door=bind(part(source,id)), tower=bind(part(source,'hill/wall'));
  const first=draw(source);
  const tint=previewLittle(source,tintLittle(source,id,'#f000fa'));
  assert.deepEqual(tint.changed,[id]);
  const next=draw(tint.source);
  let colored=0;
  for(let i=16;i<next.fixed.bytes.length;i+=20) {
    const a=first.fixed.bytes,b=next.fixed.bytes;
    if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2])continue;
    assert.equal(b[i],240); assert.equal(b[i+1],0); assert.equal(b[i+2],250);
    colored++;
  }
  assert.equal(colored,36); // 12 triangles of just the door
  const moved=previewLittle(tint.source,{base:1,ops:[
    {op:'add',path:'',code:'edit village/west move 1 0 0'},
    {op:'remove',path:'port/deck'}
  ]},1);
  assert.equal(draw(moved.source).info.pier,null);
  const old=first.info.homes[0], now=draw(moved.source).info.homes[0];
  near(now.x-old.x,1);
  const result=resolve(door,littleParts(moved.source,'workshop'));
  assert.equal(result.status,'attached');
  near(result.point[0]-part(source,id).path[0][0],1);
  const replacement=buildings(island,recipe({landmark:'observatory',season:'winter'}));
  const after=littleParts(replacement,'workshop');
  assert.equal(resolve(tower,after).status,'shape');
  assert.equal(resolve(door,after).status,'attached');
});

test('mesh adapter rejects over-budget sources before writing any triangle', () => {
  const sink={tri(){assert.fail('scene was only partly checked')}};
  const start='little 1\nbox small #ffffff 1 1 1\n';
  assert.throws(()=>drawBuildings(sink,sink,start+'row more 512 1 0 0\n orb ball #ffffff 2 2 2\nend'),/60,000/);
  assert.throws(()=>drawBuildings(sink,sink,start+'box giant #ffffff 2 2 2 at 2000 0 0'),/上限/);
  assert.throws(()=>drawBuildings(sink,sink,start+'use bad absent'),/未定義/);
  const {info}=draw(start+'orb far #ff00aa .7 .7 .7 near 12 bob 1 4');
  assert.equal(info.warnings.length,2);
});

test('all five primitive types produce finite positions, normal bytes, lights and flags', () => {
  const {fixed}=draw([
    'little 1', 'mat bulb #ffff00 glow', 'group test at 2 1 -3 rot 3 -19 12',
    'box panel #112233 2 1 3','orb light bulb .41 .31 .21',
    'rod pole #aa7733 .2 0 3','hoop frame #154555 .3 .1',
    'tri flag #ff22cc 0 3 0 0 2.5 0 1 2.75 0','end'
  ].join('\n'));
  const kinds=new Set();
  for(let j=0;j<fixed.size*3;j++){
    const [x,y,z]=fixed.floats.subarray(j*5,j*5+3);
    assert.ok([x,y,z].every(Number.isFinite));
    const [nx,ny,nz]=new Int8Array(fixed.bytes.buffer,j*20+12,3);
    assert.ok(Math.abs(Math.hypot(nx,ny,nz)-127)<1);
    kinds.add(fixed.bytes[j*20+19]);
  }
  assert.deepEqual(kinds,new Set([0,1,2]));
});

test('a village window can emit warm light at night', () => {
  const {fixed}=draw('little 1\ngroup village\n group west\n box pane #315964 .5 .8 .05\n end\nend');
  assert.equal(fixed.bytes[19],4);
});
