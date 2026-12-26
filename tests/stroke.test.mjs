import test from 'node:test';
import assert from 'node:assert/strict';
import {stroke,shapes} from '../lib/stroke.mjs';
import {validateInk,generateIsland} from '../lib/island.mjs';
import {blank,bytes,propose,observe} from '../lib/world.mjs';
import {recipe} from '../lib/recipe.mjs';
import {searchIslands,measureIsland} from '../lib/search.mjs';

test('stroke · translated and uniformly scaled pointer input yields the same integer stroke',()=>{
  const path=[[10,10],[11,11],[44,44],[44,44],[78,78]];
  assert.deepEqual(stroke(path),[[-34,-34],[34,34]]);
  assert.deepEqual(stroke(path.map(([x,z])=>[200+2*x,500+2*z])),stroke(path));
  for(const p of [[],null,[[2,3]],[[1,2],[1,2]],[[NaN,1],[0,1]],[[1,2],[-1e9,2]]])
    assert.throws(()=>stroke(p));
});

test('stroke · keep the extrema and closure within the 24-point budget',()=>{
  const points=Array.from({length:3200},(_,k)=>[40*Math.sin(k*.7),30*Math.sin(k*.19)]);
  points.push([0,0]);
  const line=stroke(points);
  assert.equal(line.length,24);
  assert.deepEqual(validateInk(line),line);
  assert.deepEqual(line[0],line.at(-1));
  for(const key of Object.keys(shapes)){
    const ink=shapes[key];
    assert.deepEqual(validateInk(ink),ink);
    assert.deepEqual(stroke(ink),ink);
  }
});

test('stroke · reject incomplete patches, remove the stroke on exit and preserve classic settings size',()=>{
  assert.equal(bytes(blank().recipe),146);
  const ink=structuredClone(shapes['三日月']);
  const book=blank({form:'sketch',ink});
  const snapshot=observe(book);
  ink[0][0]=0;
  assert.deepEqual(book.recipe,snapshot.recipe);
  snapshot.recipe.ink[0][0]=0;
  assert.deepEqual(book.recipe.ink,shapes['三日月']);
  for(const set of [{form:'sketch'},{ink},{form:'ridge',ink}]){
    assert.throws(()=>propose(book,{base:0,set}));
  }
  const winter=propose(book,{base:0,set:{season:'winter'}});
  assert.deepEqual(winter.recipe.ink,book.recipe.ink);
  const cape=propose(winter,{base:1,set:{form:'cape'}});
  assert.ok(!Object.hasOwn(cape.recipe,'ink'));
});

test('stroke · lifestyle candidates regenerate from the same line with measured routes',()=>{
  for(const ink of Object.values(shapes)){
    const settings=recipe({form:'sketch',ink});
    const {current,best}=searchIslands(settings,['quiet','coast']);
    assert.equal(best.length,3);
    for(const {seed,metrics} of [current,...best]){
      const island=generateIsland({...settings,seed});
      assert.deepEqual(measureIsland(island),metrics);
    }
  }
});
