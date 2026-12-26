import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,materialize,propose} from '../lib/world.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {allowed,atDoor,contains,local,outside,roomFloor,roomTag} from '../lib/rooms.mjs';
import {Explorer,clear} from '../ui/explore.mjs';
import {doorwayPath} from '../ui/visit.mjs';

const base=materialize(blank());
const west=base.props.rooms[0];
const edit=code=>materialize(propose(base.book,{base:0,ops:[{op:'add',path:'',code}]}),base);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
class Walker extends Explorer {
  bind(){} // Drive the same update loop directly, without DOM event listeners.
  constructor(world){
    const uploads=[];
    super({clientWidth:1100,clientHeight:800},()=>{},mesh=>uploads.push(mesh?.size??0));
    this.uploads=uploads;
    this.attach(world);
  }
  follow(){
    assert.ok(this.visit.guide);
    for(let i=0;i<300&&this.visit.guide;i++){
      this.frame(1/30);
      assert.ok(clear(this.world,...this.foot,this.visit));
    }
    assert.equal(this.visit.guide,null);
  }
}

test('standard shells and leaves have separate tags, with no extra exterior geometry',()=>{
  assert.deepEqual(base.props.rooms.map(r=>r.key),['west','east','north','mill']);
  for(const r of base.props.rooms){
    assert.equal(roomTag(base.props.rooms,r.id+'/door'),16*r.index+8);
    assert.equal(roomTag(base.props.rooms,r.id+'/wall'),16*r.index);
    assert.equal(roomTag(base.props.rooms,r.id+'/roof'),0);
    const p=outside(r,.2,r.doorZ+.6),[x,z]=local(r,...p);
    near(x,.2);near(z,r.doorZ+.6);
    assert.ok(atDoor(r,...p));
    near(roomFloor(r,...outside(r,0,0),-1),r.floor);
  }
  const tags=new Set();
  for(let i=19;i<base.uploads.houses.bytes.length;i+=20)tags.add(base.uploads.houses.bytes[i]>>3);
  assert.deepEqual(tags,new Set([0,2,3,4,5,6,7,8,9]));
  assert.equal(base.props.triangles,base.uploads.houses.size+base.uploads.rotor.size);
});

test('one interior at a time, no movement recorded in the book or Little L',()=>{
  const w=new Walker(base),before=JSON.stringify(base.book),ll=base.source;
  assert.deepEqual(w.uploads,[]);
  for(const r of base.props.rooms){
    assert.ok(w.visit.porch(r));w.follow();
    assert.equal(w.visit.inside,true);
    assert.equal(w.visit.room,r);
    near(w.visit.swing,Math.PI/2);
    near(w.cam.eye[1],r.floor+1.45);
    assert.ok(w.visit.cross());w.follow();
    assert.ok(w.visit.near&&!w.visit.inside);
    near(w.visit.swing,0);
    w.home();assert.equal(w.visit.room,null);
  }
  assert.deepEqual(w.uploads,base.props.rooms.flatMap(r=>[buildInterior(r).mesh.size,0]));
  assert.equal(JSON.stringify(base.book),before);
  assert.equal(base.source,ll);
});

for(const landmark of ['mill','beacon','observatory']){
  test(landmark+' island supports free, fast and guided walking through every doorway',()=>{
    const island=materialize(blank({form:'lagoon',seed:0,landmark,season:'winter'}));
    const w=new Walker(island);
    for(const r of island.props.rooms){
      const {mesh,blocks}=buildInterior(r);
      assert.ok(mesh.size>0&&mesh.size<=5000);
      assert.deepEqual(mesh.bytes,buildInterior(r).mesh.bytes);
      assert.ok(!allowed(r,blocks,...outside(r,1,r.foot-.1)));
      assert.ok(blocks.length);
      for(const {x,z} of blocks)assert.ok(!allowed(r,blocks,...outside(r,x,z)));
      w.visit.porch(r,false);
      w.keys.add('ShiftLeft');w.keys.add('KeyW');
      for(let i=0;i<8;i++)w.frame(.1);
      assert.ok(w.visit.inside);assert.ok(clear(island,...w.foot,w.visit));
      w.keys.clear();
      w.keys.add('KeyS');
      for(let i=0;i<9;i++)w.frame(.1);
      w.keys.clear();assert.ok(!w.visit.inside);
      w.visit.porch(r);w.follow();w.visit.cross();w.follow();
      assert.ok(w.visit.near);
    }
  });
}

test('every reachable sampled floor and approach point has a route past furniture',()=>{
  const rooms=[...base.props.rooms];
  for(const landmark of ['beacon','observatory'])rooms.push(materialize(blank({landmark})).props.rooms.at(-1));
  for(const r of rooms){
    const {blocks}=buildInterior(r),seen=new Set(),q=[[0,30]];
    let entries=0,exits=0;
    // 2.5 cm flood fill. Include the pockets behind pots and beside the tables.
    while(q.length){
      const [i,j]=q.pop(),key=i*512+j;
      if(seen.has(key))continue;
      seen.add(key);
      const x=(i+.5)/40,z=(j+.5)/40,p=outside(r,x,z);
      if(Math.abs(x)>2.24||z< -2.24||z>4.4||!allowed(r,blocks,...p))continue;
      if(atDoor(r,...p)||contains(r,...p)){
        const leaving=!atDoor(r,...p);
        const route=doorwayPath(r,blocks,[x,z],leaving);
        assert.ok(route,r.key+' at '+[x,z]);
        if(leaving)exits++;else entries++;
      }
      q.push([i+1,j],[i-1,j],[i,j+1],[i,j-1]);
    }
    assert.ok(entries>6000&&exits>5000);
  }
});

test('regenerating a lot carries the visitor in local coordinates, replacing the tower releases it',()=>{
  const w=new Walker(base);
  w.visit.porch(west);w.follow();
  const u=local(west,...w.foot);
  const next=materialize(blank({form:'cape',seed:47}),base);
  w.attach(next);
  assert.ok(w.visit.inside);assert.equal(w.visit.room,next.props.rooms[0]);
  local(w.visit.room,...w.foot).forEach((a,i)=>near(a,u[i]));
  w.visit.porch(next.props.rooms.at(-1));w.follow();
  w.attach(materialize(blank({form:'cape',seed:47,landmark:'beacon'}),next));
  assert.ok(!w.visit.inside);
  assert.ok(clear(w.world,...w.foot,w.visit));
});

test('tinted doors stay operable, detached or hidden leaves disable only that entrance',()=>{
  const tint=edit('edit village/west/door tint #ed654c');
  assert.match(tint.source,/#ed654c/i);
  assert.deepEqual(tint.props.rooms,base.props.rooms);
  for(const code of ['edit village/west/door move .3 0 0','edit village/west/door hide']){
    const w=new Walker(base);
    w.visit.porch(west);w.follow();
    const next=edit(code);
    assert.deepEqual(next.props.rooms.map(r=>r.key),['east','north','mill']);
    w.attach(next);assert.ok(!w.visit.inside);
    assert.equal(roomTag(next.props.rooms,'village/west/wall'),0);
  }
});

test('taking control cancels the guide and orbiting releases the room',()=>{
  const w=new Walker(base);
  w.visit.porch(west);
  w.keys.add('KeyW');w.frame(.1);w.keys.clear();
  assert.equal(w.visit.guide,null);
  assert.ok(w.visit.room);
  w.home();w.frame(.05);
  assert.equal(w.uploads.at(-1),0);
  assert.equal(w.visit.swing,0);
});

test('walk directly from the village square with no doorway selection or shortcuts',()=>{
  const w=new Walker(base);
  w.walk('village');
  assert.equal(w.visit.room,null);
  w.keys.add('KeyW');
  for(let i=0;i<42;i++)w.frame(1/30);
  assert.ok(w.visit.inside);
  assert.equal(w.visit.room.key,'north');
  w.keys.clear();w.keys.add('KeyS');
  for(let i=0;i<42;i++)w.frame(1/30);
  assert.equal(w.visit.inside,false);
  assert.equal(w.visit.room,null);
  assert.equal(w.uploads.at(-1),0);
});
