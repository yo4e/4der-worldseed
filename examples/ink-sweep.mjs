// Replay the two 256-island surveys without starting a server or renderer.
import { generateIsland } from '../lib/island.mjs';
import { recipe } from '../lib/recipe.mjs';
import { buildings, drawBuildings } from '../lib/buildings.mjs';
import { craftLayer, samples } from '../lib/craft.mjs';
import { garden } from '../lib/world.mjs';
import { shapes, stroke } from '../lib/stroke.mjs';
import { clear, floor, trail } from '../ui/explore.mjs';

const points = (n,f) => Array.from({length:n},(_,i)=>f(i));
const reliefs = [1,.5,1.6];
const fixed = [
  ...['三日月','輪','うねり','星'].map(name=>shapes[name]),
  [[-34,20],[-24,-22],[20,-23],[34,23]],
  [[-34,0],[34,0]], [[0,-34],[0,34]], [[-34,34],[34,-34]], [[-34,-34],[34,34]],
  [[-27,-34],[27,34],[-27,34],[27,-34]],
  [[34,-34],[-34,-34],[-34,34],[34,34]],
  [[-34,-34],[34,-34],[34,34],[-34,34],[-34,-34]],
  [[-34,-12],[34,12],[-34,-12]],
  points(24,i=>[i%2?34:-34, Math.round(-34+68*i/23)]),
  stroke(points(61,i=>{
    const a=i*Math.PI/30;
    return [16*Math.sin(a)**3,-13*Math.cos(a)+5*Math.cos(2*a)+2*Math.cos(3*a)+Math.cos(4*a)];
  })),
  stroke(points(80,i=>[i*Math.sin(i*.2),i*Math.cos(i*.2)]))
];
const fixtures = fixed.flatMap(ink=>points(16,i=>({
  ink, seed:[4217,2331,20261226,816,0,2147483647][i]??i*3943,
  relief:reliefs[i%3], season:['spring','summer','autumn','winter'][i%4],
  landmark:['mill','beacon','observatory'][i%3]
})));

function randomCases() {
  let state=97531;
  const rng=()=> (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  // Generate all lines first, then draw a terrain seed and relief for each.
  const lines=points(256,i=>{
    const angle=rng()*Math.PI, c=Math.cos(angle), s=Math.sin(angle);
    const n=2+Math.floor(23*rng()), width=[0,.05,.65,1][i%4];
    return stroke(points(n,j=>{
      const u=width===1 ? rng()-.5 : j/(n-1)-.5, v=(rng()-.5)*width;
      return [c*u-s*v,s*u+c*v];
    }));
  });
  return lines.map(ink=>({
    ink, seed:Math.floor(2147483648*rng()), relief:reliefs[Math.floor(rng()*3)],
    season:'spring', landmark:'mill'
  }));
}

// Same tour endpoints and movement thresholds as Explorer.frame and .move.
function walk(world,m) {
  const {island,props}=world;
  for (const [goal,route] of Object.entries(island.routes)) {
    const path=trail(route), end=Math.max(1,path.total-(goal==='hill'?3.9:1.4));
    let blocked=false, wet=false, steep=false, last;
    for (let j=0;j<=Math.ceil(end*10);j++) {
      const [x,,z]=path.at(Math.min(j/10,end)), y=floor(world,x,z);
      m.points++;
      if (!clear(world,x,z)) blocked=true;
      if (y<=.01) wet=true;
      m.minFloor=Math.min(m.minFloor,y);
      if (last) {
        const delta=Math.abs(last.y-y);
        if (delta>=.25+1.2*Math.hypot(last.x-x,last.z-z)) steep=true;
        m.maxStep=Math.max(m.maxStep,delta);
      }
      last={x,y,z};
      for (const h of props.homes) {
        const c=Math.cos(h.yaw), s=Math.sin(h.yaw), dx=x-h.x, dz=z-h.z;
        const u=Math.max(0,Math.abs(c*dx-s*dz)-h.width/2);
        const v=Math.max(0,Math.abs(s*dx+c*dz)-h.depth/2);
        m.minWall=Math.min(m.minWall,Math.hypot(u,v));
      }
    }
    m.routes++;
    if (blocked) m.blocked++;
    if (wet) m.wet++;
    if (steep) m.steep++;
  }
}

// The three sample bodies use fixed dimensions, without random expressions.
// Read each footprint once from the actual triangles of an isolated work.
function bounds(island,source,body) {
  const art=craftLayer(island,{port:body},source);
  const [x,,z]=art.positions.port;
  const mats=source.split('\n').filter(s=>s.startsWith('mat ')).join('\n');
  let w=0,d=0;
  const scan={tri(a,b,c){
    for (const [u,,v] of [a,b,c]) {
      w=Math.max(w,Math.abs(u-x));
      d=Math.max(d,Math.abs(v-z));
    }
  }};
  drawBuildings(scan,scan,'little 1\n'+mats+art.source);
  return {w,d};
}

function survey(inputs) {
  const sink={tri(){}}, extents={};
  const m={islands:0,homes:0,routes:0,points:0,blocked:0,wet:0,steep:0,
    minWall:Infinity,minFloor:Infinity,maxStep:0,placements:0,minRoad:Infinity,maxRise:0};
  for (const input of inputs) {
    const r=recipe({...input,form:'sketch'}), island=generateIsland(r);
    const source=buildings(island,r), props=drawBuildings(sink,sink,source);
    m.islands++;
    m.homes+=props.homes.length;
    walk({island,props,trees:garden(island,r.grove)},m);
    for (const [key,body] of Object.entries(samples)) {
      const {w,d}=extents[key]??=bounds(island,source,body);
      const crafts={port:body,village:body,hill:body,garden:body};
      const {positions}=craftLayer(island,crafts,source);
      for (const [x,y,z] of Object.values(positions)) {
        m.placements++;
        for (let i=-10;i<=10;i++) for (let j=-10;j<=10;j++) {
          const u=x+i*w/10, v=z+j*d/10;
          m.minRoad=Math.min(m.minRoad,island.road(u,v));
          m.maxRise=Math.max(m.maxRise,Math.abs(island.height(u,v)-y));
        }
      }
    }
  }
  return m;
}

console.log(JSON.stringify({fixed:survey(fixtures),random:survey(randomCases())},null,2));
