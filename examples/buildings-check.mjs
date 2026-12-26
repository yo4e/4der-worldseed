import { generateIsland } from '../lib/island.mjs';
import { buildings, drawBuildings } from '../lib/buildings.mjs';
import { Mesh } from '../lib/geometry.mjs';
import { recipe } from '../lib/recipe.mjs';
import { compile } from '../lib/little.mjs';

function wallDistance(home,x,z) {
  const c=Math.cos(home.yaw), s=Math.sin(home.yaw);
  const dx=x-home.x, dz=z-home.z;
  const a=Math.abs(c*dx-s*dz)-home.width/2;
  const b=Math.abs(s*dx+c*dz)-home.depth/2;
  return Math.hypot(Math.max(0,a),Math.max(0,b));
}

function sample({routes},homes) {
  let min=Infinity;
  for (const line of Object.values(routes)) {
    for (let j=1;j<line.length;j++) {
      const [x,,z]=line[j-1], [x2,,z2]=line[j];
      for (let k=0;k<=10;k++) {
        const t=k/10;
        for (const h of homes) min=Math.min(min,wallDistance(h,x+t*(x2-x),z+t*(z2-z)));
      }
    }
  }
  return min;
}

// Architecture only. Excludes the additional sky object and all terrain.
const counts=[];
for (const landmark of ['mill','beacon','observatory']) {
  for (const season of ['summer','winter']) {
    const r=recipe({seed:4217,form:'bay',relief:1,roof:'clay',landmark,season});
    const source=buildings(generateIsland(r),r);
    const scene=compile(source), a=new Mesh(), b=new Mesh();
    drawBuildings(a,b,source);
    counts.push({landmark,season,bytes:scene.bytes,primitives:scene.nodes.filter(n=>n.mat).length,
      triangles:a.size+b.size,rotor:b.size,meshBytes:a.bytes.length+b.bytes.length});
  }
}
const roads={islands:0,below90cm:0,minMetres:Infinity,worst:null};
const sink={tri(){}};
for (const form of ['ridge','bay','cape','lagoon']) {
  for(let i=0;i<32;i++) {
    const seed=[4217,2331,20261226,816,0,2147483647][i] ?? i*3943;
    const relief=[.5,1,1.6][i%3];
    const r=recipe({seed,form,relief}), island=generateIsland(r);
    const {homes}=drawBuildings(sink,sink,buildings(island,r));
    const d=sample(island,homes);
    if (d<roads.minMetres) {
      roads.minMetres=d;
      roads.worst={seed,form,relief};
    }
    if (d<.9) roads.below90cm++;
    roads.islands++;
  }
}
console.log(JSON.stringify({counts,roads},null,2));
