import test from 'node:test';
import assert from 'node:assert/strict';
import {generateIsland,validateInk} from '../lib/island.mjs';

const strokes = {
  vertical:[[0,-34],[0,34]],
  horizontal:[[-34,0],[34,0]],
  slash:[[34,-34],[-34,34]],
  diagonal:[[-34,-34],[34,34]],
  loop:[[0,-34],[24,-24],[34,0],[24,24],[0,34],[-24,24],[-34,0],[-24,-24],[0,-34]],
  inlet:[[-34,34],[-34,-34],[34,-34],[34,34]],
  narrow:[[0,-34],[1,34],[-1,-34],[0,34]],
  cross:[[-34,-34],[34,34],[34,-34],[-34,34]],
  wave:[[-34,21],[-19,-21],[0,6],[16,-19],[34,22]],
  dense:Array.from({length:24},(_,i)=>[i%2?-34:34,Math.round(68*i/23)-34])
};
const draw=(ink,seed=4217,relief=1)=>generateIsland({form:'sketch',seed,relief,ink});
const survey=process.argv.includes('--survey');

test('ink · validate the bounds, pair structure, distinct neighbours and centre before drawing',()=>{
  for (const ink of [
    undefined,null,{},[],[[0,0]], [...strokes.dense,[0,0]],
    [[-34,0],null,[34,0]], [[-34,0],[0],[34,0]], [[-34,0],[0,0,0],[34,0]],
    [[-34,0],[34,.5]], [[-34,0],[34,'0']], [[-34,0],[34,NaN]],
    [[-35,0],[33,0]], [[-33,33],[33,-33]], [[-34,-5],[34,7]],
    [[1,-34],[1,34]], [[-34,0],[-34,0],[34,0]]
  ]) {
    assert.throws(()=>validateInk(ink),RangeError);
    assert.throws(()=>draw(ink),RangeError);
  }
  const ink=[[-34,0],[0,-1],[34,2],[-34,0]];
  const checked=validateInk(ink);
  assert.deepEqual(checked,ink);
  assert.notEqual(checked[0],ink[0]);
});

function heights({height}) {
  const points=[];
  for (let x=-60; x<=60; x++) for (let z=-60; z<=60; z++) points.push(height(x,z));
  return points;
}
test('ink · a repeat, a reversal and a retrace preserve the drawing',()=>{
  const ink=strokes.wave;
  const original=draw(ink), grid=heights(original);
  const changed=draw(ink,4218);
  assert.notDeepEqual(heights(changed),grid);
  assert.notDeepEqual(changed.sites,original.sites);
  assert.notDeepEqual(heights(draw(ink,4217,1.6)),grid);
  for (const points of [ink,ink.toReversed(),[...ink,...ink.toReversed().slice(1)]]) {
    const next=draw(points);
    assert.deepEqual(next.sites,original.sites);
    assert.deepEqual(next.routes,original.routes);
    assert.deepEqual(heights(next),grid);
  }
});

// Compare the published continuous surface to the original drawing without
// using the generator's distance field, accumulated costs or sampled road Y.
function measure(input,stats) {
  const {ink,seed,relief}=input;
  const start=performance.now();
  const {height,road,routes,sites,stats:{seaView,filled,packed}}=draw(ink,seed,relief);
  stats.ms.push(performance.now()-start);
  stats.fills+=filled.length;
  stats.packed+=Number(packed);
  const {port,hill,garden}=sites;
  assert.ok(port.z>Math.max(...ink.map(p=>p[1])));
  assert.ok(hill.y>sites.village.y && sites.village.y>port.y);
  if (seaView) {
    stats.views++;
    assert.ok(height(seaView.x,seaView.z)<0 && Math.hypot(seaView.x,seaView.z)>42);
    for (let n=1; n<1000; n++) {
      const t=n/1000;
      const y=height(hill.x+(seaView.x-hill.x)*t,hill.z+(seaView.z-hill.z)*t);
      assert.ok(y<(hill.y+1.6)*(1-t),'sight');
    }
  }
  for (const [name,r] of Object.entries({port:4,village:8,hill:4,garden:6})) {
    const {x,y,z}=sites[name];
    for (let i=0; i<48; i++) {
      const a=i*Math.PI/24;
      assert.equal(height(x+r*Math.cos(a),z+r*Math.sin(a)),y,name+' pad');
    }
  }
  for (let dx=-5; dx<=5; dx+=.5) for (let dz=6; dz<=12; dz+=.5) {
    assert.ok(height(port.x+dx,port.z+dz)<0,'pier');
  }
  for (let i=1; i<ink.length; i++) {
    const [x,z]=ink[i-1], [u,v]=ink[i], n=Math.ceil(Math.hypot(u-x,v-z)/.2);
    for (let j=0; j<=n; j++) {
      const y=height(x+(u-x)*j/n,z+(v-z)*j/n);
      stats.inkFloor=Math.min(stats.inkFloor,y);
      stats.samples++;
      assert.ok(y>0,'ink');
    }
  }
  // Check the empty side as well, including the central hole of the loop.
  const wet={vertical:[28,0],horizontal:[0,28],diagonal:[-30,30],
    slash:[30,30],loop:[0,0],inlet:[0,0],narrow:[-28,0]}[input.name];
  if (wet) assert.ok(height(...wet)<0,'expected water');
  const position=({x,y,z})=>[x,y,z];
  for (const name of ['village','hill','garden']) {
    const line=routes[name];
    assert.deepEqual(line[0],position(port));
    assert.deepEqual(line.at(-1),position(sites[name]));
    stats.paths++;
    let distance=0;
    for (let i=1; i<line.length; i++) {
      const [x,,z]=line[i-1], dx=line[i][0]-x, dz=line[i][2]-z;
      const len=Math.hypot(dx,dz), n=Math.ceil(len/.2);
      assert.ok(len>0);
      distance+=len;
      let previous=height(x,z);
      for (let j=1; j<=n; j++) {
        const u=x+dx*j/n, v=z+dz*j/n, y=height(u,v);
        const grade=Math.abs(y-previous)*n/len;
        const low=Math.min(y,height(u+dz/len,v-dx/len),height(u-dz/len,v+dx/len));
        assert.ok(low>0 && grade<.43 && road(u,v)<1e-8,'road');
        stats.roadFloor=Math.min(stats.roadFloor,low);
        stats.grade=Math.max(stats.grade,grade);
        previous=y;
      }
    }
    stats.longest=Math.max(stats.longest,distance);
  }
  assert.ok(road(garden.x,garden.z+3)>2,'bench');
  for (const [dx,dz] of [[-4,-1],[0,-1.6],[4,-.7]]) {
    assert.ok(road(garden.x+dx,garden.z+dz)>1,'tree');
  }
}

const counters=()=>({samples:0,inkFloor:Infinity,paths:0,roadFloor:Infinity,grade:0,longest:0,views:0,fills:0,packed:0,ms:[]});

test('ink · if the last plot does not fit, move the village and garden too',()=>{
  // Four cases where placing the village and garden greedily left no hill.
  const stats=counters();
  for (const [seed,relief] of [[245117301,.5],[1669708053,.5],[2053418857,1],[1552277269,1]]) {
    measure({name:'horizontal',ink:strokes.horizontal,seed,relief},stats);
  }
  assert.equal(stats.packed,4);
  assert.equal(stats.views,4);
  assert.equal(stats.fills,0);
});

test('ink · thin strokes, loops and intersections preserve land, open water, pads and roads',()=>{
  const seeds=[4217,0,2147483647];
  if (survey) for (let i=3; i<32; i++) seeds.push(Math.imul(i,755644343)&0x7fffffff);
  const stats=counters();
  for (const [name,ink] of Object.entries(strokes)) for (const [i,seed] of seeds.entries()) {
    for (const relief of survey?[.5,1,1.6]:[[1,.5,1.6][i]]) {
      const input={name,ink,seed,relief};
      try {measure(input,stats)}
      catch(e){e.message=JSON.stringify(input)+' '+e.message;throw e}
    }
  }
  assert.equal(stats.views,stats.ms.length);
  assert.equal(stats.fills,0);
  if (survey) {
    const {ms,...summary}=stats;
    ms.sort((a,b)=>a-b);
    const quantile=p=>ms[Math.ceil(p*ms.length)-1];
    console.log(JSON.stringify({...summary,islands:ms.length,p50ms:quantile(.50),p95ms:quantile(.95)}));
  }
});
