import test from 'node:test';
import assert from 'node:assert/strict';
import { craftLayer, samples } from '../lib/craft.mjs';
import { buildings, drawBuildings } from '../lib/buildings.mjs';
import { generateIsland } from '../lib/island.mjs';
import { recipe } from '../lib/recipe.mjs';
import { compile, littleParts, previewLittle, tintLittle } from '../lib/little.mjs';

const options=recipe({seed:4217,form:'bay',landmark:'mill'});
const island=generateIsland(options);
const scene=buildings(island,options);
const layer=crafts=>craftLayer(island,crafts,scene);
const keys=['port','village','hill','garden'];
const craftId=key=>'craft'+key[0].toUpperCase()+key.slice(1);
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0002,a+' differs from '+b);

// Traverse triangles from the same compiler that feeds the actual island.
// This marker color is reserved by this test only.
function marked(source) {
  let minY=Infinity, minX=Infinity, maxX=-Infinity, minZ=Infinity, maxZ=-Infinity;
  const check = {tri(a,b,c,color) {
    if (color!==0x0abc01) return;
    for (const [x,y,z] of [a,b,c]) {
      minY=Math.min(y,minY);
      minX=Math.min(x,minX); maxX=Math.max(x,maxX);
      minZ=Math.min(z,minZ); maxZ=Math.max(z,maxZ);
    }
  }};
  drawBuildings(check,check,source);
  return [(minX+maxX)/2,minY,(minZ+maxZ)/2];
}

test('workshop is opt-in, stable across key order, and isolated by site',()=>{
  assert.deepEqual(craftLayer(island),{source:'',positions:{}});
  const first=layer({hill:samples.sculpture,port:samples.kiosk});
  const second=layer({port:samples.kiosk,hill:samples.sculpture});
  assert.deepEqual(first,second);
  assert.deepEqual(first.positions.hill,layer({hill:samples.sculpture}).positions.hill);
  assert.match(first.source,/group craftHill at/);
  assert.match(first.source,/group craftPort at/);
  assert.doesNotThrow(()=>compile(scene+first.source));
  assert.doesNotThrow(()=>compile(scene+craftLayer(island,{port:samples.lantern}).source));
  assert.ok(Object.isFrozen(samples));
});

test('each sample fits all four sites and an existing post can be tinted independently',()=>{
  for (const body of Object.values(samples)) {
    const crafts=Object.fromEntries(keys.map(k=>[k,body]));
    const art=layer(crafts);
    const source=scene+art.source;
    const parts=littleParts(source);
    for(const key of keys){
      const [x,y,z]=art.positions[key];
      assert.ok(parts.some(p=>p.object.startsWith(craftId(key)+'/')));
      close(y,island.height(x,z));
      assert.ok(island.road(x,z)>.9);
    }
    const sink={tri(){}};
    assert.ok(drawBuildings(sink,sink,source).triangles<60000);
    const id='craftPort/'+(body===samples.lantern?'paper':body===samples.kiosk?'cup':'flower/sun');
    const changed=previewLittle(source,tintLittle(source,id,'#2ce0d4'));
    assert.deepEqual(changed.changed,[id]);
  }
});

test('actual mesh touches ground even with rotated, scaled, offset and seeded geometry',()=>{
  for (const text of [
    'box off #0abc01 1 .7 .3 at 5 3.4 -17 rot 5 38 50',
    'group g at 0 -3 1 scale .7 .9 1\n rod cone #0abc01 .67 0 1.33 rot -76 40 0\nend',
    'tri sail #0abc01 0 .9 0 .7 -1 0 -.71 -.4 -.12',
    'scatter ink 5 1 1\n orb bubble #0abc01 .15 .11~.41 .21 at 0 -1~1 0\nend',
    'hoop wheel #0abc01 .73 .11 rot 73 47 14'
  ]) {
    const art=layer({port:text});
    const coordinates=marked(scene+art.source);
    coordinates.forEach((v,j)=>close(v,art.positions.port[j]));
  }
});

test('balanced breakouts, hidden global edits and escaped settings are rejected',()=>{
  for(const text of [
    'end\nbox elsewhere #ffffff 1 1 1\ngroup sneak',
    'end\r\nedit hill/wall hide\r\ngroup fake',
    'end // exit\rseed 33\rgroup return',
    'end\nmat paint #000000 matte\ngroup return',
    'end\ndef outside\nbox a #aaaaaa 1 1 1\nend\ngroup again',
    'edit garden/bench/seat hide','mat secret #000000 glow','def copy\nend','water 0 #00ffff',
    'little 1\nbox thing #000000 1 1 1', 'use unknown noSuchDefinition',
    'group incomplete', 'orb a #ffffff 1 1 1\norb a #111111 1 1 1',
    '// only a comment','group empty\nend','',[],null
  ]) assert.throws(()=>layer({village:text}));
  assert.throws(()=>layer({garden:samples.kiosk,pond:samples.lantern}));
  assert.throws(()=>layer(JSON.parse('{"__proto__":"x"}')));
  assert.throws(()=>layer([]));
  const legitimate='// end is fine in comments\r\nbox room #fffabc 1 1 1 // end';
  const out=layer({garden:legitimate});
  assert.ok(compile(scene+out.source).nodes.some(n=>n.id==='craftGarden/room'));
});

test('checks UTF-8 bytes, physical size and triangle count before placement',()=>{
  const basic='box room #fffabc 1 1 1\n//';
  const exact=basic+'x'.repeat(8000-basic.length);
  assert.doesNotThrow(()=>layer({garden:exact}));
  for(const text of [
    exact+'x',basic+'灯'.repeat(2700),
    'box tooWide #ffffff 3.1 1 1','box tooDeep #ffffff 1 1 3.5',
    'box tooHigh #ffffff 2 5.1 2','group g scale 3 2 3\n orb x #000000 .6 .6 .6\nend',
    'row many 1000 .001 0 0\n box piece #fffabc .001 .02 .03\nend'
  ])assert.throws(()=>layer({port:text}));
});

test('placement survives rebuilding a different island and avoids the built-in landmarks',()=>{
  for (const [form,seed] of [['ridge',2331],['lagoon',816],['bay',4217],['cape',20261226]]) {
    const r=recipe({form,seed}), land=generateIsland(r);
    const source=buildings(land,r);
    const crafts=Object.fromEntries(keys.map(k=>[k,samples.kiosk]));
    const {positions}=craftLayer(land,crafts,source);
    for (const [key,[x,y,z]] of Object.entries(positions)) {
      const site=land.sites[key], dx=x-site.x, dz=z-site.z;
      assert.ok(y>0 && land.road(x,z)>1);
      if(key==='port') assert.ok(Math.abs(dx)>2.5 || dz< -1.8);
      if(key==='hill') assert.ok(Math.hypot(dx,dz)>3.25);
      if(key==='garden') assert.ok(Math.abs(dx)>3 || Math.abs(dz-3)>1.8);
      if(key==='village') {
        const sink={tri(){}};
        for(const h of drawBuildings(sink,sink,source).homes){
          const c=Math.cos(h.yaw), s=Math.sin(h.yaw);
          const a=Math.abs((x-h.x)*c-(z-h.z)*s);
          const b=Math.abs((x-h.x)*s+(z-h.z)*c);
          assert.ok(a>h.width/2+1 || b>h.depth/2+1);
        }
      }
    }
  }
});

// Optional broader placement check. Bounds are from the real sample meshes;
// each sample uses only literal dimensions, with no random or copied assets.
if (process.env.WORLDSEED_SWEEP==='1') test('place three samples on four sites across 128 islands',()=>{
  const bounds={};
  const materials=scene.split('\n').filter(s=>s.startsWith('mat ')).join('\n');
  for (const [key,body] of Object.entries(samples)) {
    const placement=layer({port:body});
    const [x,,z]=placement.positions.port;
    let w=0,d=0;
    const sink={tri(a,b,c) {
      for (const p of [a,b,c]) {
        w=Math.max(w,Math.abs(x-p[0]));
        d=Math.max(d,Math.abs(z-p[2]));
      }
    }};
    drawBuildings(sink,sink,'little 1\n'+materials+placement.source);
    bounds[key]={w,d};
  }
  let count=0,min=Infinity,max=0;
  for (const form of ['ridge','bay','cape','lagoon']) for (let i=0;i<32;i++) {
    const seed=[4217,2331,20261226,816,0,2147483647][i]??i*3943;
    const r=recipe({seed,form,relief:[.5,1,1.6][i%3]});
    const land=generateIsland(r), original=buildings(land,r);
    for (const [name,body] of Object.entries(samples)) {
      const {w,d}=bounds[name];
      const all=Object.fromEntries(keys.map(k=>[k,body]));
      const art=craftLayer(land,all,original);
      for (const [x,y,z] of Object.values(art.positions)) {
        count++;
        for(let u=-10;u<=10;u++)for(let v=-10;v<=10;v++){
          const px=x+u*w/10, pz=z+v*d/10;
          min=Math.min(min,land.road(px,pz));
          max=Math.max(max,Math.abs(land.height(px,pz)-y));
        }
      }
    }
  }
  console.log({placements:count,minRoadDistance:min,maxHeightDifference:max});
  assert.equal(count,1536);
  assert.ok(min>.75 && max<.08);
});
