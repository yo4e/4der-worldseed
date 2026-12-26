// Run with node examples/indoors.mjs. No network, GPU or browser required.
import assert from 'node:assert/strict';
import {blank,materialize} from '../lib/world.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {local} from '../lib/rooms.mjs';
import {shapes} from '../lib/stroke.mjs';
import {samples} from '../lib/craft.mjs';
import {Explorer,clear,floor} from '../ui/explore.mjs';

class Walker extends Explorer {
  bind(){} // Repeatable input in place of DOM listeners.
}
const kinds=['mill','beacon','observatory'];
const stock=new Map();
for(const landmark of kinds){
  for(const r of materialize(blank({landmark})).props.rooms)stock.set(r.key,r);
}
const costs={};
for(const r of stock.values()){
  const {mesh}=buildInterior(r);
  const times=[];
  for(let i=0;i<65;i++){
    const start=performance.now();
    buildInterior(r);
    if(i>=5)times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  costs[r.key]={triangles:mesh.size,bytes:mesh.bytes.byteLength,
    median_ms:+((times[29]+times[30])/2).toFixed(3),p95_ms:+times[56].toFixed(3)};
}
console.log(process.version,process.platform,process.arch);
console.table(costs);

let islands=0,doors=0,frames=0,toggles=0;
const seeds=[4217,0,2147483647,20261226,6217,2331,816,9932,32324,89385,1552277269,245117301];
for(const form of ['bay','cape','lagoon','ridge','sketch']){
  for(const landmark of kinds)for(const [j,seed] of seeds.entries()){
    const settings={form,landmark,seed,season:['spring','summer','autumn','winter'][j%4],
      relief:[.5,1,1.6][j%3],density:[.63,1,0][j%3]};
    if(form==='sketch')settings.ink=j<8?Object.values(shapes)[j%4]:
      j===8?[[0,-34],[0,34]]:[[-34,0],[34,0]];
    const book=blank(settings);
    book.crafts={village:samples.kiosk,hill:samples.kiosk};
    const world=materialize(book);
    assert.equal(world.props.rooms.length,4);
    const walker=new Walker({clientWidth:1372,clientHeight:824},()=>{});
    walker.attach(world);
    const {visit}=walker;
    islands++;
    for(const r of world.props.rooms){
      const dt=[.05,.035,1/60][doors%3];
      const label=[form,seed,landmark,r.key].join('/');
      function walk(key,reached){
        if(key)walker.keys.add(key);
        for(let i=0;i<240&&!reached();i++){
          const prev=walker.foot,y=floor(world,...prev);
          walker.frame(dt);frames++;
          const next=walker.foot,h=floor(world,...next);
          const step=Math.hypot(next[0]-prev[0],next[1]-prev[1]);
          assert.ok(step<.32&&h>.01&&Math.abs(h-y)<.25+step*1.2,label);
          assert.ok(visit.room===r&&clear(world,...next,visit),label);
        }
        if(key)walker.keys.delete(key);
        assert.ok(reached(),'timeout '+label);
      }
      function toggle(){
        const foot=walker.foot.slice(),opened=visit.open;
        assert.ok(visit.target,label+' knob outside view');
        assert.ok(visit.toggle(),label);
        walk(null,()=>!visit.moving);
        assert.deepEqual(walker.foot,foot);
        assert.equal(visit.open,!opened);
        toggles++;
      }
      visit.porch(r);
      walker.frame(dt);frames++;
      for(const direction of [1,-1]){
        let ticks=0;
        walk('KeyW',()=>++ticks>Math.ceil(1.15/dt));
        assert.equal(visit.state,'closed');
        assert.ok(!visit.inside&&visit.near,label);
        toggle();
        walk('KeyW',()=>visit.inside&&local(r,...walker.foot)[1]<.08);
        walker.yaw+=direction*Math.PI;
        walker.frame(dt);frames++;
        toggle(); // Close from the room and check that walking cannot reopen it.
        ticks=0;
        walk('KeyW',()=>++ticks>Math.ceil(.85/dt));
        assert.ok(visit.inside&&!visit.open,label);
        toggle();
        walk('KeyW',()=>visit.near&&local(r,...walker.foot)[1]>r.doorZ+1.44);
        walker.yaw-=direction*Math.PI;
        walker.frame(dt);frames++;
        toggle();
      }
      doors++;
    }
  }
}
console.log({islands,doors,crossings:doors*4,toggles,frames});
