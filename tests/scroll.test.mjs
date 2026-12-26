import test from 'node:test';
import assert from 'node:assert/strict';
import {scrollIntent} from '../ui/scroll.mjs';

const wheel=(deltaX,deltaY,timeStamp=0,extra={})=>
  ({deltaX,deltaY,timeStamp,deltaMode:0,ctrlKey:false,...extra});

test('horizontal wheel input turns both ways without zoom, with bounded jumps',()=>{
  const right=scrollIntent(wheel(80,7));
  assert.equal(right.axis,'x');
  assert.equal(right.turn,80*.0045);
  assert.equal(right.zoom,1);
  assert.equal(scrollIntent(wheel(-80,0,12),right).turn,-right.turn);
  assert.equal(scrollIntent(wheel(2400,9)).turn,100*.0045);
  assert.equal(scrollIntent(wheel(-1100,0)).turn,-100*.0045);
});

test('ordinary vertical wheels and pinch retain the orbit zoom curve',()=>{
  for(const dy of [-240,-75.5,1,300]){
    const result=scrollIntent(wheel(.1,dy));
    assert.equal(result.axis,'y');
    assert.equal(result.turn,0);
    assert.equal(result.zoom,Math.exp(Math.max(-100,Math.min(100,dy))*.0023));
  }
  const pinch=scrollIntent(wheel(8,-2,10,{ctrlKey:true}),scrollIntent(wheel(10,0)));
  assert.equal(pinch.zoom,Math.exp(-2*.0023));
  assert.equal(pinch.turn,0);
  assert.equal(scrollIntent(wheel(9,0,0,{ctrlKey:true})).axis,'');
});

test('diagonal motion and trackpad inertia stay on the initial axis',()=>{
  let last;
  for(const [i,[dx,dy]] of [[25,9],[18,21],[9,10],[3,4],[.3,1],[0,1]].entries()){
    last=scrollIntent(wheel(dx,dy,10*i),last);
    assert.equal(last.axis,'x');
    assert.equal(last.turn,dx*.0045);
    assert.equal(last.zoom,1);
  }
  const vertical=scrollIntent(wheel(2,14));
  assert.equal(scrollIntent(wheel(9,-7,11),vertical).turn,0);
  assert.equal(scrollIntent(wheel(4,0,22),vertical).turn,0);
});

test('a decisive direction change takes effect immediately, small changes after a pause',()=>{
  const pan=scrollIntent(wheel(12,3));
  const zoom=scrollIntent(wheel(1,18,15),pan);
  assert.equal(zoom.axis,'y');
  assert.equal(scrollIntent(wheel(17,2,30),zoom).axis,'x');
  const tiny=scrollIntent(wheel(0,2,80),pan);
  assert.equal(tiny.zoom,1);
  assert.equal(scrollIntent(wheel(0,2,150),tiny).axis,'y');
});

test('line and page deltas use CSS pixel equivalents, idle input produces no motion',()=>{
  assert.deepEqual(scrollIntent(wheel(2,0,10,{deltaMode:1})),scrollIntent(wheel(32,0,10)));
  assert.deepEqual(scrollIntent(wheel(0,-1,10,{deltaMode:2})),scrollIntent(wheel(0,-100,10)));
  assert.deepEqual(scrollIntent(wheel(0,0,21)),{axis:'',time:21,turn:0,zoom:1});
});
