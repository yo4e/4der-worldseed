import test from 'node:test';
import assert from 'node:assert/strict';
import { generateIsland } from '../lib/island.mjs';
import { measureIsland, searchIslands, readWishes, wishNames } from '../lib/search.mjs';

const demo={seed:4217,form:'bay',relief:1};
const forms=['bay','ridge','lagoon','cape'];
const wishes=Object.keys(wishNames);
const trio=['coast','quiet','trail'];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);

test('search · short phrases match distinct wishes, without autofilling a missing one', () => {
  for (const [id,label] of Object.entries(wishNames)) assert.deepEqual(readWishes(label),[id]);
  assert.deepEqual(readWishes('海辺の村と静かな庭で長い散歩'),trio);
  assert.deepEqual(readWishes('すぐ会える、高台の眺め'),['close','view']);
  assert.deepEqual(readWishes('海に近い村、海辺の村、ひっそりした庭'),['coast','quiet']);
  assert.deepEqual(readWishes('ＱＵＩＥＴ trail'),['quiet','trail']);
  assert.deepEqual(readWishes('空に飛行船'),[]);
  for (const list of [[],null,'close',['quiet','quiet'],['not-a-wish'],['__proto__'],wishes]) {
    assert.throws(()=>searchIslands(demo,list));
  }
  for (const count of [0,1.5,129,NaN,Infinity,'16']) {
    assert.throws(()=>searchIslands(demo,['coast'],count));
  }
  assert.throws(()=>searchIslands({...demo,seed:-1},['view']));
});

test('search · a closed lake beside the village does not count as sea', () => {
  const sites={
    village:{x:0,y:2,z:0}, garden:{x:3,y:7,z:4}, port:{x:3,y:1,z:6}, hill:{x:3,y:13,z:11}
  };
  const metrics=measureIsland({
    sites,
    routes:{hill:[[3,1,6],[3,13,11]]}, // a 5 m run and 12 m rise
    height:(x,z)=>Math.min(20.25-Math.max(Math.abs(x),Math.abs(z)),Math.hypot(x-3,z)-1)
  });
  assert.deepEqual(metrics,{coast:20.25,quiet:2,trail:13,close:5,view:13});
});

test('search · all 16 seeds are independently ranked in metres, keeping form and relief', () => {
  const input={...demo,form:'lagoon',relief:0.85};
  const answer=searchIslands(input,trio);
  assert.equal(answer.current.seed,input.seed);
  assert.equal(answer.best.length,3);
  const rows=[];
  for (let seed=input.seed-7; seed<=input.seed+8; seed++) {
    const m=measureIsland(generateIsland({...input,seed}));
    const values=[(40-m.coast)/30,(m.quiet-15)/30,(m.trail-25)/80]
      .map(n=>Math.max(0,Math.min(1,n)));
    const score=0.5*(Math.min(...values)+values.reduce((a,b)=>a+b)/3);
    if (seed===input.seed) {
      assert.deepEqual(answer.current.metrics,m);
      near(answer.current.score,score);
    } else rows.push({seed,score,metrics:m});
  }
  rows.sort((a,b)=>b.score-a.score||a.seed-b.seed);
  assert.deepEqual(answer.best,rows.slice(0,3));
});

test('search · boundary wraparound, stable scales and wish-order invariance', () => {
  const max=2147483647;
  const first=searchIslands({...demo,seed:0},trio,4);
  assert.deepEqual(first.best.map(r=>r.seed).sort((a,b)=>a-b),[1,2,max]);
  const last=searchIslands({...demo,seed:max},trio,4);
  assert.deepEqual(last.best.map(r=>r.seed).sort((a,b)=>a-b),[0,1,max-1]);
  const again=searchIslands({...demo,seed:0,season:'winter',hour:1},[...trio].reverse(),4);
  assert.deepEqual(again,first);
  const expanded=searchIslands({...demo,seed:0},trio,6);
  assert.deepEqual(expanded.current,first.current);
  assert.ok(expanded.best[0].score>=first.best[0].score);
  assert.deepEqual(first.best.find(r=>r.seed===max),last.current);
});

test('search · even when the original wins, alternatives exclude it', () => {
  const input={...demo,seed:4214};
  const {current,best:alternatives}=searchIslands(input,['quiet'],4);
  assert.ok(current.score>alternatives[0].score);
  assert.deepEqual(searchIslands(input,['quiet'],1),{current,best:[]});
  for (const key of wishes) {
    const {best}=searchIslands(demo,[key],4);
    const sign=['coast','close'].includes(key)?-1:1;
    assert.ok(best.every((row,i)=>row.seed!==demo.seed &&
      (!i || sign*row.metrics[key]<=sign*best[i-1].metrics[key])));
  }
});

test('search · the map worker and a newly materialized world use identical sites and routes', async () => {
  // Run the browser message handler with a local message sink, without a DOM.
  const {materialize,blank,preview}=await import('../lib/world.mjs');
  const start=materialize(blank(demo));
  const previous=globalThis.self;
  let data;
  try {
    globalThis.self={postMessage(message){data=structuredClone(message)}};
    await import('../ui/search-worker.mjs');
    await self.onmessage({data:{recipe:start.book.recipe,wishes:readWishes('海辺の村と静かな庭')}});
  } finally {
    if (previous===undefined) delete globalThis.self;
    else globalThis.self=previous;
  }
  assert.deepEqual(data.rows.map(r=>r.seed),[4217,4214,4219,4223]);
  for (const row of data.rows) {
    const {next}=preview(start,{base:0,set:{seed:row.seed}});
    assert.deepEqual(row.sites,next.island.sites);
    assert.deepEqual(row.routes,next.island.routes);
    assert.equal(row.relief.length,128*128);
    assert.ok(row.relief.some(n=>n>80));
  }
});

if (process.argv.includes('--survey')) {
  // Calibrate with the same examples used to set fixed ranges. Keep the
  // evaluation sample completely separate from these 192 islands.
  const calibration=[];
  for (const form of forms) for (const relief of [0.5,1,1.6]) {
    for (let seed=1000;seed<1016;seed++) calibration.push(measureIsland(generateIsland({form,seed,relief})));
  }
  for (const key of wishes) {
    const sorted=calibration.map(m=>m[key]).sort((a,b)=>a-b);
    console.log(key,'[min, p50, max]',[sorted[0],sorted[95],sorted.at(-1)]);
  }
  const fixed=[];
  for (const form of forms) for (const relief of [0.5,1,1.6]) {
    for (let j=0;j<2;j++) fixed.push({seed:2000+64*fixed.length,form,relief});
  }
  for (const query of [...wishes.map(key=>[key]),trio,['quiet','close']]) {
    let improved=0, tied=0, worse=0, all=0, beforeScore=0, afterScore=0;
    const before=query.map(()=>0), after=query.map(()=>0), ms=[];
    for (const config of fixed) {
      const t=performance.now(), {current,best}=searchIslands(config,query);
      ms.push(performance.now()-t);
      const winner=best[0];
      const delta=winner.score-current.score;
      if (delta>1e-10) improved++;
      else if (delta< -1e-10) worse++;
      else tied++;
      beforeScore+=current.score;
      afterScore+=winner.score;
      let ok=true;
      query.forEach((k,i)=>{
        const a=current.metrics[k], b=winner.metrics[k];
        before[i]+=a; after[i]+=b;
        if (['coast','close'].includes(k) ? b>a+1e-10 : b<a-1e-10) ok=false;
      });
      if (ok) all++;
    }
    ms.sort((a,b)=>a-b);
    const avg=x=>x/fixed.length;
    console.log(JSON.stringify({
      query, improved, tied, worse, allNonWorse:all,
      before:before.map(avg), after:after.map(avg),
      scoreBefore:avg(beforeScore), scoreAfter:avg(afterScore),
      p50ms:ms[11],p95ms:ms[22]
    }));
  }
}
