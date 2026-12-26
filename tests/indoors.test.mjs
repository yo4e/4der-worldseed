import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,materialize,propose} from '../lib/world.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {allowed,atDoor,local,outside,roomFloor,roomTag} from '../lib/rooms.mjs';
import {Explorer,clear} from '../ui/explore.mjs';
import {hitsKnob,knobTarget} from '../ui/visit.mjs';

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
  walkFrames(key,n){
    if(key)this.keys.add(key);
    for(let i=0;i<n;i++){
      this.frame(1/30);
      assert.ok(clear(this.world,...this.foot,this.visit));
    }
    if(key)this.keys.delete(key);
  }
  useDoor(){
    const p=this.foot.slice(),a=this.yaw,open=this.visit.open;
    assert.ok(this.visit.toggle());
    assert.equal(this.visit.state,open?'closing':'opening');
    assert.equal(this.visit.toggle(),false);
    this.walkFrames(null,15);
    assert.deepEqual(this.foot,p);
    assert.equal(this.yaw,a);
    assert.equal(this.visit.state,open?'closed':'open');
  }
  enter(r){
    this.visit.porch(r);
    this.frame(.05);
    assert.ok(this.visit.target);
    this.useDoor();
    this.walkFrames('KeyW',48);
    assert.ok(this.visit.inside);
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
    w.enter(r);
    assert.equal(w.visit.inside,true);
    assert.equal(w.visit.room,r);
    near(w.visit.swing,Math.PI/2);
    near(w.cam.eye[1],r.floor+1.45);
    w.walkFrames('KeyS',45);
    w.useDoor();
    assert.ok(w.visit.near&&!w.visit.inside);
    near(w.visit.swing,0);
    w.home();assert.equal(w.visit.room,null);
  }
  assert.deepEqual(w.uploads,base.props.rooms.flatMap(r=>[buildInterior(r).mesh.size,0]));
  assert.equal(JSON.stringify(base.book),before);
  assert.equal(base.source,ll);
});

for(const landmark of ['mill','beacon','observatory']){
  test(landmark+' island supports manual doors and fast walking through every doorway',()=>{
    const island=materialize(blank({form:'lagoon',seed:0,landmark,season:'winter'}));
    const w=new Walker(island);
    for(const r of island.props.rooms){
      const {mesh,blocks}=buildInterior(r);
      assert.ok(mesh.size>0&&mesh.size<=5100);
      assert.deepEqual(mesh.bytes,buildInterior(r).mesh.bytes);
      assert.ok(!allowed(r,blocks,...outside(r,1,r.foot-.1)));
      assert.ok(blocks.length);
      for(const {x,z} of blocks)assert.ok(!allowed(r,blocks,...outside(r,x,z)));
      w.visit.porch(r);
      w.walkFrames('KeyW',45);
      assert.ok(!w.visit.inside&&w.visit.target);
      w.useDoor();
      w.keys.add('ShiftLeft');w.keys.add('KeyW');
      for(let i=0;i<8;i++)w.frame(.1);
      assert.ok(w.visit.inside);assert.ok(clear(island,...w.foot,w.visit));
      w.keys.clear();
      w.keys.add('KeyS');
      for(let i=0;i<21;i++)w.frame(.1);
      w.keys.clear();assert.ok(!w.visit.inside);
      w.home();
    }
  });
}

test('knob follows both faces of each leaf with mouse and touch tolerances',()=>{
  for(const [width,height] of [[910,724],[390,480],[320,310]]){
    const w=new Walker(base);
    Object.assign(w.canvas,{clientWidth:width,clientHeight:height});
    for(const r of base.props.rooms){
      w.visit.porch(r);w.frame(.05);
      const outside=w.visit.target;
      assert.ok(outside.x>width/2&&outside.y<height);
      assert.ok(hitsKnob(outside,outside.x+19,outside.y));
      assert.ok(hitsKnob(outside,outside.x-26,outside.y,true));
      assert.ok(!hitsKnob(outside,0,0,true));
      w.useDoor();
      const opened=w.visit.target;
      assert.ok(opened.x<width/2);
      assert.ok(!hitsKnob(opened,outside.x,outside.y,true));
      w.walkFrames('KeyW',78);
      assert.equal(w.visit.target,null);
      w.yaw+=Math.PI;w.frame(.04);
      const fromInside=w.visit.target;
      assert.ok(fromInside.x>width/2);
      w.useDoor();
      assert.ok(w.visit.target.x<width/2);
      w.useDoor();
      w.walkFrames('KeyW',68);
      assert.ok(!w.visit.inside);
      w.home();
    }
  }
  assert.equal(knobTarget(null,0,null,800,600),null);
});

test('a standing visitor blocks closure and can clear the swing in either direction',()=>{
  const w=new Walker(base);
  for(const r of base.props.rooms){
    w.visit.porch(r);w.useDoor();
    for(let z=r.doorZ-.43;z<r.doorZ+.2;z+=.08){
      w.foot=outside(r,0,z);w.frame(.03);
      assert.equal(w.visit.toggle(),false);
      assert.ok(w.visit.open);
    }
    w.walkFrames('KeyW',36);
    w.useDoor();
    w.walkFrames('KeyS',70);
    assert.ok(w.visit.inside);
    w.useDoor();
    w.walkFrames('KeyS',35);
    assert.ok(!w.visit.inside);
    w.home();
  }
});

test('a closed door never admits the walker even with coarse time steps',()=>{
  const w=new Walker(base);
  for(const r of base.props.rooms){
    w.visit.porch(r);
    w.keys.add('KeyW');w.keys.add('ShiftLeft');
    for(let j=0;j<30;j++)w.frame(.1);
    assert.equal(w.visit.state,'closed');
    assert.ok(w.visit.target);
    assert.ok(!w.visit.inside);
    w.keys.clear();
    assert.ok(w.visit.toggle());
    w.walkFrames('KeyW',10);
    assert.equal(w.visit.state,'opening');
    assert.ok(!w.visit.inside);
    w.walkFrames('KeyW',32);
    assert.ok(w.visit.inside);
    w.home();
  }
});

test('regenerating a lot carries the visitor in local coordinates, replacing the tower releases it',()=>{
  const w=new Walker(base);
  w.enter(west);
  const u=local(west,...w.foot);
  const next=materialize(blank({form:'cape',seed:47}),base);
  w.attach(next);
  assert.ok(w.visit.inside);assert.equal(w.visit.room,next.props.rooms[0]);
  local(w.visit.room,...w.foot).forEach((a,i)=>near(a,u[i]));
  w.enter(next.props.rooms.at(-1));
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
    w.enter(west);
    const next=edit(code);
    assert.deepEqual(next.props.rooms.map(r=>r.key),['east','north','mill']);
    w.attach(next);assert.ok(!w.visit.inside);
    assert.equal(roomTag(next.props.rooms,'village/west/wall'),0);
  }
});

test('orbiting releases the room and resets the temporary hinge',()=>{
  const w=new Walker(base);
  w.visit.porch(west);
  w.keys.add('KeyW');w.frame(.1);w.keys.clear();
  w.useDoor();
  assert.ok(w.visit.room);
  w.home();w.frame(.05);
  assert.equal(w.uploads.at(-1),0);
  assert.equal(w.visit.swing,0);
});

test('walk directly from the village square with no doorway selection or shortcuts',()=>{
  const w=new Walker(base);
  w.walk('village');
  assert.equal(w.visit.room,null);
  w.walkFrames('KeyW',65);
  assert.equal(w.visit.state,'closed');
  assert.ok(w.visit.target);
  w.useDoor();
  w.walkFrames('KeyW',44);
  assert.ok(w.visit.inside);
  assert.equal(w.visit.room.key,'north');
  w.walkFrames('KeyS',74);
  assert.equal(w.visit.inside,false);
  assert.equal(w.visit.room,null);
  assert.equal(w.uploads.at(-1),0);
});
