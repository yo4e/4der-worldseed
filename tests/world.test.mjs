// End-to-end data boundary. Feed the public world API the same JSON a visitor
// can save, then compare the actual scene, triangle buffers and mark positions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, bytes, checkBook, materialize, observe, preview, propose } from '../lib/world.mjs';
import { display, readWords, recipe } from '../lib/recipe.mjs';

const roundtrip = value => JSON.parse(JSON.stringify(value));
const add = code => ({op:'add',path:'',code});
const door = 'village/west/door';
const paint = add('edit '+door+' tint #36acf0');
const secret = '明日、橋の向こうを描く。';
const initial = materialize(blank({seed:4217, form:'bay', grove:'birch', landmark:'mill', extra:'airship'}));
const notes = initial.locations.map(({target},i) => ({
  id:'private_'+i, text:secret+i, target, done:i===1
}));
const saved = {...initial.book, revision:5, notes};
const current = materialize(saved,initial);

function edit(world,patch) {
  return preview(world,{base:world.book.revision,...patch});
}
function findMark(world,id) {
  return world.marks.find(m=>m.target.object===id);
}
function sameScene(a,b) {
  for (const field of ['source','baseSource','props','flora','trees','parts','marks','locations']) {
    assert.deepEqual(a[field],b[field],field);
  }
  assert.deepEqual(a.island.sites,b.island.sites);
  assert.deepEqual(a.island.routes,b.island.routes);
}
function buffers(world) {
  const {houses,rotor,plants,ground}=world.uploads;
  return [houses.bytes,rotor.bytes,plants.bytes,ground.mesh.bytes,ground.tex];
}

test('world · short Japanese examples select the recipe and the requested walk', () => {
  assert.deepEqual(readWords('春の岬に灯台を建てて、夕暮れにして'), {
    set:{season:'spring',form:'cape',landmark:'beacon',hour:17.5},visit:null
  });
  assert.deepEqual(readWords('春の入り江、青い屋根、空飛ぶクジラ').set,
    {season:'spring',form:'bay',roof:'blue',extra:'whale'});
  assert.deepEqual(readWords('港から丘の風車まで歩く'),{set:{landmark:'mill'},visit:'hill'});
  assert.equal(readWords('午後3時').set.hour,15);
  assert.equal(readWords('午前３時').set.hour,3);
  assert.equal(readWords('午後12時').set.hour,12);
  assert.equal(readWords('午前12時').set.hour,0);
  assert.equal(display('hour',readWords('23時59分').set.hour),'23:59');
  const {set,visit}=readWords('種４２、環礁の白樺の庭を歩く。森を３５％、１７時３０分');
  assert.deepEqual(set,{form:'lagoon',seed:42,density:0.35,hour:17.5});
  assert.equal(visit,'garden');
  assert.equal(display('hour',set.hour),'17:30');
  const {next}=edit(current,{set});
  const site=next.island.sites[visit];
  assert.deepEqual(next.island.routes[visit].at(-1),[site.x,site.y,site.z]);
  for (const invalid of ['', '猫を追加', '森を101%', '24時', '17:60',
    '種は1.5の岬', '森を-2%', '100時', '午後13時', '春'.repeat(301)]) {
    assert.throws(()=>readWords(invalid));
  }
});

test('world · full JSON replay restores selected marks, every path and all uploaded bytes', () => {
  const requested=propose(saved,{base:5,set:{form:'ridge',season:'winter',extra:'whale'},ops:[paint]});
  const json=JSON.stringify(requested), first=materialize(requested);
  assert.equal(bytes(json),Buffer.byteLength(json));
  assert.equal(bytes(requested),bytes(json));
  assert.equal(first.book.revision,6);
  assert.equal(first.marks.length,7);
  assert.ok(first.marks.every(mark=>mark.status==='attached'));
  assert.equal(first.marks[1].done,true);
  const replay=materialize(JSON.parse(json));
  sameScene(first,replay);
  const a=buffers(first),b=buffers(replay);
  for (let i=0;i<a.length;i++) {
    assert.ok(a[i].byteLength>0);
    assert.equal(Buffer.compare(a[i],b[i]),0,'upload '+i);
  }
});

test('world · partner view omits the note list, bodies and bindings, and cannot mutate the book', () => {
  const {next,diff}=edit(current,{ops:[paint]});
  const state=observe(next.book);
  assert.deepEqual(Object.keys(state).sort(),['crafts','format','ops','recipe','revision']);
  assert.deepEqual(state.ops,[paint]);
  for (const value of [JSON.stringify(state),next.source,JSON.stringify(diff)]) {
    assert.ok(!value.includes(secret) && !value.includes('private_'));
  }
  assert.equal(next.book.notes.length,7);
  state.recipe.seed=17;
  state.ops[0].code='changed outside';
  assert.equal(next.book.recipe.seed,4217);
  assert.equal(next.book.ops[0].code,paint.code);
  assert.deepEqual(next.book.notes,saved.notes);
  assert.throws(()=>edit(current,{notes:[],set:{season:'summer'}}));
});

test('world · reject wrong versions, unknown fields and malformed imports', () => {
  for (const data of [
    {seed:0.5}, {seed:2147483648}, {seed:'0'}, {form:'constructor'}, {roof:'lime'},
    {hour:Infinity}, {density:-0.1}, {relief:1.61}, {extra:'__proto__'}, {audio:true}
  ]) assert.throws(()=>recipe(data));
  for (const patch of [
    {base:4,set:{season:'spring'}}, {base:'5',set:{season:'spring'}}, {base:5},
    {base:5,set:{}}, {base:5,set:{extra:'unknown'}}, {base:5,clearOps:'yes'},
    {base:5,ops:[{op:'rename',path:'hill'}]}, {base:5,ops:[{op:'add',path:''}]},
    {base:5,ops:[{op:'remove',path:'skywork',code:{notes:[secret]}}]},
    {base:5,ops:[{op:'remove',path:'skywork',code:'unused'}]},
    {base:5,ops:[{op:'remove',path:'@sky'}]}, {base:5,ops:[add('花'.repeat(22000))]},
    {base:5,ops:Array(33).fill(paint)}, {base:5,ops:[{...paint,source:'little 1'}]}
  ]) assert.throws(()=>propose(saved,patch));
  const n=notes[0];
  for (const override of [
    {format:'worldseed/0'}, {revision:Number.MAX_SAFE_INTEGER}, {revision:-1}, {revision:1.5},
    {notes:Array.from({length:33},(_,i)=>({...n,id:String(i)}))},
    {notes:[n,n]}, {notes:[{...n,text:' '}]}, {notes:[{...n,text:'雪'.repeat(281)}]},
    {notes:[{...n,target:{...n.target,u:1.01}}]}, {notes:[{...n,done:0}]},
    {notes:[{...n,id:'memo/1'}]}, {notes:'invalid'}, {extraNotes:[]},
    {notes:Array.from({length:32},(_,i)=>({...n,id:String(i),target:{...n.target,shape:'x'.repeat(10000)}}))}
  ]) assert.throws(()=>checkBook({...saved,...override}));
});

test('world · a failing second operation cannot partly change the visible scene or saved state', () => {
  const snapshot=roundtrip(current.book);
  const before=roundtrip(current.marks);
  const text=current.source;
  for (const bad of [
    {op:'remove',path:'nonexistent'},
    add('use robot missingDefinition'),
    add('box giant #ffaabb 2 4 4 at 2000 0 0'),
    add('row many 512 1 0 0\n orb b #ff0000 2 2 2\nend'),
    add('water 0 #00ffff')
  ]) {
    assert.throws(()=>edit(current,{set:{roof:'blue'},ops:[paint,bad]}));
    assert.deepEqual(current.book,snapshot);
    assert.deepEqual(current.marks,before);
    assert.equal(current.source,text);
  }
  const {next,diff}=edit(current,{ops:[paint]});
  assert.deepEqual(diff.changed,[door]);
  assert.deepEqual(next.book.ops,[paint]);
  assert.throws(()=>preview(next,{base:5,set:{hour:9}}));
  assert.equal(current.book.revision,5);
});

test('world · moving the island carries all three marked branches in their local coordinates', () => {
  const {next,impact}=edit(current,{set:{form:'lagoon',seed:20261226}});
  assert.notDeepEqual(next.island.sites,current.island.sites);
  for (const id of ['lumi','nagi','mio']) {
    const from=findMark(current,id), to=findMark(next,id);
    assert.equal(to.status,'attached');
    assert.deepEqual(to.target,from.target);
    assert.ok(to.target.u>0 && to.target.u<1);
    assert.equal(impact[current.marks.indexOf(from)].change,'moved');
    for (const [i,axis] of ['x','y','z'].entries()) {
      const shift=next.island.sites.garden[axis]-current.island.sites.garden[axis];
      assert.ok(Math.abs(to.point[i]-from.point[i]-shift)<1e-9);
    }
  }
  sameScene(next,materialize(roundtrip(next.book)));
});

test('world · replace one tree and tower, reopen while held, then restore exact positions', () => {
  const {next,impact}=edit(current,{set:{grove:'new',landmark:'beacon'}});
  const held=['hill/wall','nagi'];
  assert.equal(impact.filter(e=>e.change==='held').length,held.length);
  for (const m of next.marks) {
    if (held.includes(m.target.object)) {
      assert.equal(m.status,'shape');
      assert.equal(m.point,null);
    } else assert.deepEqual(m,findMark(current,m.target.object));
  }
  const reopened=materialize(roundtrip(next.book));
  assert.deepEqual(reopened.book.notes,saved.notes);
  assert.deepEqual(reopened.marks,next.marks);
  const restored=edit(reopened,{set:{grove:'birch',landmark:'mill'}});
  assert.equal(restored.impact.filter(e=>e.change==='restored').length,2);
  assert.deepEqual(restored.next.marks,current.marks);
});

test('world · time, density, branch blossoms and level of detail keep the underlying place', () => {
  const time=edit(current,{set:{hour:22}}).next;
  assert.deepEqual(Object.keys(time.uploads),[]);
  const empty=edit(time,{set:{density:0}}).next;
  assert.deepEqual(Object.keys(empty.uploads),['plants']);
  assert.equal(empty.flora.count,0);
  assert.equal(empty.trees.length,3);
  const bloom=edit(empty,{set:{grove:'bloom'}}).next;
  assert.deepEqual(bloom.trees.filter(t=>t.bloom).map(t=>t.id),['lumi']);
  const detail=materialize(bloom.book,bloom,true);
  assert.deepEqual(Object.keys(detail.uploads),['plants']);
  for (const w of [time,empty,bloom,detail]) {
    assert.equal(w.island,current.island);
    assert.deepEqual(w.marks,current.marks);
  }
});

test('world · Little L tint, resize and removal have different effects on marks', () => {
  const bench='garden/bench/seat', plank='port/deck[16]/plank';
  const ops=[paint,{op:'set',path:bench,code:'box seat oak 3 .13 .67 at 0 .533 0'},
    {op:'remove',path:'port/deck'}];
  const {next,diff}=edit(current,{ops});
  assert.deepEqual(diff.changed.sort(),[bench,door]);
  assert.ok(diff.removed.includes(plank));
  assert.equal(next.props.pier,null);
  assert.deepEqual(findMark(next,door),findMark(current,door));
  assert.equal(findMark(next,bench).status,'shape');
  assert.equal(findMark(next,plank).status,'missing');
  assert.deepEqual(findMark(next,'nagi'),findMark(current,'nagi'));
  assert.deepEqual(edit(next,{clearOps:true}).next.marks,current.marks);
});

test('world · a custom airship edit cannot silently move to a different sky object', () => {
  const {next}=edit(current,{ops:[add('edit skywork/nose tint #00ffaa')]});
  assert.throws(()=>edit(next,{set:{extra:'whale'}}));
  assert.equal(next.book.recipe.extra,'airship');
  for (const [extra,id] of [['whale','skywork/chin'],['orrery','skywork/star'],['none',null]]) {
    const changed=edit(next,{set:{extra},clearOps:true}).next;
    const objects=changed.ll.filter(p=>p.object.startsWith('skywork/'));
    if (id) assert.ok(objects.some(p=>p.object===id));
    else assert.equal(objects.length,0);
    assert.deepEqual(changed.marks,current.marks);
  }
});

test('workshop · carry a task through regeneration, unmount, reload and remount',async()=>{
  const {deskExample}=await import('../lib/world.mjs');
  const original=deskExample();
  const desk=materialize(original);
  assert.equal(desk.marks[0].target.object,'craftPort/desk');
  const {next,impact}=edit(desk,{set:{form:'cape',season:'winter'}});
  assert.equal(impact[0].change,'moved');
  assert.ok(impact[0].distance>40);
  const replay=materialize(roundtrip(next.book));
  assert.deepEqual(replay.marks,next.marks);
  const removed=edit(replay,{crafts:{port:null}}).next;
  assert.equal(removed.marks[0].status,'missing');
  const again=edit(removed,{crafts:original.crafts}).next;
  assert.deepEqual(again.marks,next.marks);
  assert.throws(()=>edit(again,{crafts:{mountain:'orb no paint 1 1 1'}}));
  assert.throws(()=>edit(again,{crafts:{port:'end\ngroup fake'}}));
  assert.equal(again.marks[0].status,'attached');
  assert.ok(!JSON.stringify(observe(again.book)).includes(again.marks[0].text));
});
