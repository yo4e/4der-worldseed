import test from 'node:test';
import assert from 'node:assert/strict';
import { generateIsland } from '../lib/island.mjs';

const forms = ['bay','ridge','lagoon','cape'];
const base = {seed:4217, form:'bay', relief:1};
const xyz = s => [s.x,s.y,s.z];
const lengths = {port:4, hill:4, village:8, garden:6};
const survey = process.argv.includes('--survey');

test('island · invalid recipes fail before generating any terrain', () => {
  for (const seed of [-1, 2147483648, 0.5, '0', NaN, Infinity, null]) {
    assert.throws(() => generateIsland({...base,seed}), RangeError);
  }
  for (const form of ['mountain', 'BAY', undefined, '__proto__']) {
    assert.throws(() => generateIsland({...base,form}), RangeError);
  }
  for (const relief of [0.4999, 1.6001, '1', Infinity, NaN, null]) {
    assert.throws(() => generateIsland({...base,relief}), RangeError);
  }
});

function sample(island) {
  const points=[];
  for (let x=-67; x<68; x+=3.125) for (let z=-67; z<68; z+=3.125) {
    points.push(island.height(x,z), island.road(x,z));
  }
  return points;
}

test('island · deterministic after another island, independent of season or note edits', () => {
  const original=generateIsland(base);
  const changed=generateIsland({...base,seed:base.seed+1});
  const reopened=generateIsland({...base,season:'winter',notes:['ignored']});
  assert.deepEqual(reopened.sites,original.sites);
  assert.deepEqual(reopened.routes,original.routes);
  assert.deepEqual(reopened.stats,original.stats);
  assert.deepEqual(sample(reopened),sample(original));
  assert.notDeepEqual(changed.sites,original.sites);
  assert.notDeepEqual(sample(changed),sample(original));
});

test('island · changing the form changes the coast and the selected sites', () => {
  const maps=forms.map(form=>generateIsland({...base,form}));
  for (const name of Object.keys(lengths)) {
    assert.ok(new Set(maps.map(m=>JSON.stringify(m.sites[name]))).size>=3);
  }
  const [bay,ridge,lagoon,cape]=maps;
  assert.ok(bay.sites.port.z+15<cape.sites.port.z);
  assert.ok(Math.min(lagoon.height(10,0), lagoon.height(-10,0))<0);
  assert.ok(ridge.height(0,0)>0);
  for (const map of maps) {
    for (const [x,z] of [[-68,0],[68,68],[1,-79],[0,90]]) {
      assert.equal(map.height(x,z),-4);
      assert.equal(map.road(x,z),10);
    }
  }
});

// Independent check against all segments, without the library's spatial bins.
function referenceRoad(routes,x,z) {
  let best=10;
  for (const path of Object.values(routes)) {
    for (let i=1; i<path.length; i++) {
      const [u,,v]=path[i-1], [a,,b]=path[i];
      const len=Math.hypot(a-u,b-v);
      const nx=(a-u)/len, nz=(b-v)/len;
      const t=Math.min(len,Math.max(0,(x-u)*nx+(z-v)*nz));
      best=Math.min(best,Math.hypot(x-u-t*nx,z-v-t*nz));
    }
  }
  return best;
}

test('island · distance to nearest path agrees with exhaustive search across bin boundaries', () => {
  const {routes,road}=generateIsland(base);
  for (let x=-51; x<=51; x+=3.5) for (let z=-52; z<=52; z+=4) {
    assert.ok(Math.abs(road(x,z)-referenceRoad(routes,x,z))<1e-10);
  }
});

// Re-sample the finished terrain, rather than trusting elevations recorded on the path.
function measure(height,points,shoulders=false) {
  let floor=Infinity, grade=0, shoulder=Infinity, distance=0;
  for (let i=1; i<points.length; i++) {
    const [x,,z]=points[i-1], dx=points[i][0]-x, dz=points[i][2]-z;
    const len=Math.hypot(dx,dz);
    assert.ok(len>0);
    distance+=len;
    const n=Math.ceil(len/0.2);
    let previous=height(x,z);
    for (let j=0; j<=n; j++) {
      const u=x+dx*j/n, v=z+dz*j/n, y=height(u,v);
      floor=Math.min(floor,y);
      grade=Math.max(grade,Math.abs(y-previous)*n/len);
      previous=y;
      if (shoulders) shoulder=Math.min(shoulder,
        height(u+dz/len,v-dx/len), height(u-dz/len,v+dx/len));
    }
  }
  return {floor,grade,shoulder,distance};
}

function verify(island,stats) {
  const {height,road,sites,routes,stats:{seaView,filled,candidates}}=island;
  const {port,hill,garden}=sites;
  assert.ok(hill.z<0 && port.z>0 && Math.abs(garden.x)>=12);
  assert.ok(hill.y>sites.village.y && sites.village.y>port.y);
  for (const [name,site] of Object.entries(sites)) {
    assert.ok(candidates[name]>0);
    for (const r of [0, lengths[name]*0.5, lengths[name]]) for (let n=0; n<48; n++) {
      const angle=n*Math.PI/24;
      assert.equal(height(site.x+r*Math.cos(angle),site.z+r*Math.sin(angle)),site.y);
    }
  }
  for (let dx=-5; dx<=5; dx+=0.5) for (let dz=6; dz<=12; dz+=0.5) {
    assert.ok(height(port.x+dx,port.z+dz)<0);
  }
  // Finer than the solver's 0.5 m visibility samples. Terrain only.
  assert.ok(seaView && height(seaView.x,seaView.z)<0 && Math.hypot(seaView.x,seaView.z)>42);
  for (let n=1; n<1000; n++) {
    const t=n/1000;
    const ground=height(hill.x+(seaView.x-hill.x)*t, hill.z+(seaView.z-hill.z)*t);
    assert.ok(ground < (hill.y+1.6)*(1-t));
  }
  assert.ok(road(garden.x,garden.z+3)>2);
  for (const [dx,dz] of [[-4,-1],[0,-1.6],[4,-0.7]]) assert.ok(road(garden.x+dx,garden.z+dz)>1);
  stats.fills+=filled.length;
  stats.islands++;
  assert.deepEqual(Object.keys(routes).sort(), ['garden','hill','village']);
  for (const [name,points] of Object.entries(routes)) {
    assert.deepEqual(points[0],xyz(port));
    assert.deepEqual(points.at(-1),xyz(sites[name]));
    for (const [x,y,z] of points) {
      assert.equal(height(x,z),y);
      assert.ok(road(x,z)<1e-9);
    }
    const path=measure(height,points,true);
    const direct=measure(height,[points[0],points.at(-1)]);
    assert.ok(path.floor>0 && path.shoulder>0 && path.grade<=0.43);
    stats.routes++;
    stats.floor=Math.min(stats.floor,path.floor);
    stats.shoulder=Math.min(stats.shoulder,path.shoulder);
    stats.grade=Math.max(stats.grade,path.grade);
    stats.wet+=Number(direct.floor<=0);
    stats.steep+=Number(direct.grade>0.43);
    stats.detour+=path.distance/direct.distance;
  }
}

for (const form of forms) test('island · dry routes, pads, pier and sea view · '+form, () => {
  const seeds=[0,1,4217,20261226,2147483647];
  if (survey) for (let i=5; i<100; i++) seeds.push(Math.imul(i,755644343)&0x7fffffff);
  const stats={form,islands:0,routes:0,floor:Infinity,shoulder:Infinity,grade:0,wet:0,steep:0,detour:0,fills:0};
  const times=[];
  for (const relief of [0.5,1,1.6]) for (const seed of seeds) {
    const input={form,seed,relief};
    try {
      const start=performance.now(), island=generateIsland(input);
      times.push(performance.now()-start);
      verify(island,stats);
    } catch (error) {
      error.message=JSON.stringify(input)+' '+error.message;
      throw error;
    }
  }
  if (survey) {
    times.sort((a,b)=>a-b);
    stats.detour/=stats.routes;
    stats.p50ms=times[Math.ceil(times.length*0.5)-1];
    stats.p95ms=times[Math.ceil(times.length*0.95)-1];
    console.log(JSON.stringify(stats));
  }
});
