import test from 'node:test';
import assert from 'node:assert/strict';
import { generateIsland } from '../lib/island.mjs';
import { Mesh } from '../lib/geometry.mjs';
import { birchParts } from '../lib/birch.mjs';
import { vegetation, woodland } from '../lib/vegetation.mjs';

const base = Object.freeze({seed:4217, form:'bay', relief:1, season:'summer', density:.63});
const bay = generateIsland(base);
const empty = { height:()=>-4, road:()=>10, sites:{} };

function treesAt(island) {
  const {x,y,z} = island.sites.garden;
  return [33,42,41].map((seed,i) => Object.freeze({
    id:'tree'+i, seed, h:i===1 ? 8.6 : 7.8, individual:true, x:x+(i-1)*4,
    y:y-.1, z:z-1, yaw:[1.55,-.22,2.27][i], bloom:i===0
  }));
}

function build(island, recipe, trees, detail=false) {
  const mesh = new Mesh(detail ? 95000 : 60000);
  const stats = vegetation(mesh, island, recipe, trees, detail);
  return {mesh,stats};
}

test('Woodland · changing density adds trees without replacing existing individuals', () => {
  let previous = [];
  for (const density of [0,.10,.35,.63,.90,1]) {
    const current = woodland(bay, {...base,density});
    if (!density) assert.equal(current.length,0);
    else assert.ok(current.length > previous.length);
    const ids = new Set(previous.map(t=>t.id));
    assert.equal(new Set(current.map(t=>t.id)).size,current.length);
    assert.deepEqual(current.filter(t=>ids.has(t.id)),previous);
    assert.deepEqual(woodland(bay,{...base,density,season:'winter'}),current);
    previous = current;
  }
  assert.ok(previous.length<=204);
  assert.deepEqual(new Set(previous.map(t=>t.species)),new Set(['fir','cypress','crown']));
});

test('Woodland · all four coasts leave roads, sites and the sightline clear of tree trunks and rocks', () => {
  for (const [index,form] of ['bay','cape','ridge','lagoon'].entries()) {
    const recipe = {...base,form,density:1,seed:[4217,0,2147483647,20261226][index]};
    const land = generateIsland(recipe), hill = land.sites.hill, sea = land.stats?.seaView;
    const check = ([x,,z]) => {
      assert.ok(land.road(x,z)>=2);
      for (const [site,d] of [['port',5],['hill',6],['village',10],['garden',7]]) {
        const p = land.sites[site];
        assert.ok(Math.hypot(x-p.x,z-p.z)>=d);
      }
      if (sea) {
        const a = sea.x-hill.x, b = sea.z-hill.z;
        const t = Math.max(0,Math.min(1,((x-hill.x)*a+(z-hill.z)*b)/(a*a+b*b)));
        assert.ok(Math.hypot(x-hill.x-t*a,z-hill.z-t*b)>=.55);
      }
    };
    const sink = {tri(a,b,c,_color,kind=0) {
      if (kind===0) { check(a); check(b); check(c); }
    }};
    const stats = vegetation(sink,land,recipe,[]);
    assert.ok(stats.count>0 && stats.rocks>0 && stats.shrubs>0);
  }
});

test('Vegetation · colors, wind flags and geometry stay finite in all seasons and both meshes', () => {
  const trees = treesAt(bay);
  const colors = [];
  for (const season of ['spring','summer','autumn','winter']) {
    const recipe = {...base,density:1,season};
    const overview = build(bay,recipe,trees);
    const detail = build(bay,recipe,trees,true);
    assert.deepEqual(overview.stats,detail.stats);
    assert.equal(overview.stats.gardenTrees,3);
    assert.equal(overview.stats.flowers===0,season==='winter');
    assert.ok(overview.mesh.size<75000);
    assert.ok(detail.mesh.size>overview.mesh.size && detail.mesh.size<130000);
    const palette = new Set();
    for (const {mesh} of [overview, detail]) {
      const f = mesh.floats, bytes = mesh.bytes, kinds = new Set();
      for (let k=0; k<bytes.length; k+=20) {
        assert.ok(Number.isFinite(f[k/4]) && Number.isFinite(f[k/4+1]) && Number.isFinite(f[k/4+2]));
        kinds.add(bytes[k+19]);
        palette.add(bytes[k+16]<<16 | bytes[k+17]<<8 | bytes[k+18]);
      }
      assert.deepEqual(kinds,new Set([0,1]));
    }
    assert.ok(palette.size>100);
    for (const previous of colors) assert.notDeepEqual(palette,previous);
    colors.push(palette);
  }
});

test('Vegetation · regenerate the same buffers after detail changes, even with an intervening edit', () => {
  const trees = treesAt(bay);
  const first = build(bay,base,trees);
  build(bay,{...base,density:0,season:'winter'},[...trees].reverse(),true);
  const revisited = build(bay,base,trees);
  assert.deepEqual(revisited.stats,first.stats);
  assert.deepEqual(revisited.mesh.bytes,first.mesh.bytes);
});

test('Garden · every branch ring is centred on the saved skeleton at both resolutions', () => {
  // Test the geometry actually sent to mesh.tri before conversion to float32.
  const trees = treesAt(bay), branches = trees.flatMap(t=>birchParts(t));
  for (const detail of [false,true]) {
    const faces = [], sides = detail ? 6 : 3;
    const sink = {tri(a,b,c,color,kind=0) {
      if (color===0x9b8670 && kind===0) faces.push([a,b,c]);
    }};
    vegetation(sink,empty,base,trees,detail);
    let first = 0;
    for (const {path} of branches) {
      for (let segment=1; segment<path.length; segment++) {
        for (const end of [0,1]) {
          const center = [0,0,0];
          for (let k=0; k<sides; k++) {
            const p = faces[first+k*2][end];
            for (let d=0; d<3; d++) center[d] += p[d]/sides;
          }
          for (let d=0; d<3; d++) assert.ok(Math.abs(center[d]-path[segment-1+end][d])<1e-11);
        }
        first += 2*sides;
      }
    }
    assert.equal(first,faces.length);
  }
});

test('Garden · one flowering tree changes only its own mesh, even in snow', () => {
  const [a,b,c] = treesAt(bay), bare = {...a,bloom:false};
  const winter = {...base,season:'winter'};
  const before = build(empty,winter,[bare,b,c],true).mesh.bytes;
  const after = build(empty,winter,[a,b,c],true).mesh.bytes;
  const others = build(empty,winter,[b,c],true).mesh.bytes;
  assert.notEqual(before.length,after.length);
  assert.deepEqual(before.subarray(-others.length),others);
  assert.deepEqual(after.subarray(-others.length),others);
  assert.deepEqual(birchParts(a),birchParts(bare));
});
