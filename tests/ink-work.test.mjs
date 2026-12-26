import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, deskExample, materialize, observe, preview } from '../lib/world.mjs';

// Explicit control points, independent of the drawing UI's resampler.
const cove = [[-34,20],[-24,-22],[20,-23],[34,23]];
const crossing = [[-27,-34],[27,34],[-27,34],[27,-34]];
const horizontal = [[-34,0],[34,0]];
const vertical = [[0,-34],[0,34]];
const sites = ['port','village','garden','hill'];
const fromJSON = scene => materialize(JSON.parse(JSON.stringify(scene.book)));
const redraw = (scene,ink) => preview(scene,{
  base:scene.book.revision, set:{form:'sketch',ink}
});
const close = (a,b) => assert.ok(Math.abs(a-b)<.0002, a+' differs from '+b);
const relief = scene => Array.from({length:17*17},(_,i)=>
  scene.island.height((i%17-8)*5,(Math.floor(i/17)-8)*5));

function sameWork(a,b) {
  assert.deepEqual(a.book,b.book);
  assert.deepEqual(a.island.sites,b.island.sites);
  assert.deepEqual(a.island.routes,b.island.routes);
  assert.deepEqual(relief(a),relief(b));
  assert.deepEqual(a.positions,b.positions);
  assert.deepEqual(a.marks,b.marks);
  assert.equal(a.source,b.source);
}

test('ink · move the unfinished desk onto a drawing and revisit the same point after saving',()=>{
  const before = materialize(deskExample());
  const saved = JSON.stringify(before.book);
  const drawing = structuredClone(cove);
  const {next,impact} = redraw(before,drawing);
  drawing[0][1] = 12;
  observe(next.book).recipe.ink[0][1] = 9;
  assert.equal(JSON.stringify(before.book),saved);
  assert.equal(next.book.revision,before.book.revision+1);
  assert.deepEqual(next.book.recipe.ink,cove);
  assert.equal(next.book.recipe.form,'sketch');
  assert.deepEqual(next.book.notes,before.book.notes);
  assert.deepEqual(next.book.crafts,before.book.crafts);
  assert.equal(next.marks[0].target.object,'craftPort/desk');
  assert.equal(next.marks[0].status,'attached');
  assert.equal(impact[0].change,'moved');
  for (let i=0;i<3;i++) {
    close(next.marks[0].point[i]-before.marks[0].point[i],
      next.positions.port[i]-before.positions.port[i]);
  }
  const reopened = fromJSON(next);
  sameWork(next,reopened);
  const back = preview(reopened,{base:reopened.book.revision,set:{form:'bay'}}).next;
  assert.ok(!Object.hasOwn(back.book.recipe,'ink'));
  assert.deepEqual(back.marks,before.marks);
  assert.equal(back.source,before.source);
});

test('ink · the same seed follows different strokes and all four authored lights keep their notes',()=>{
  const book = blank({seed:4217,form:'sketch',ink:cove});
  // A shared local ID makes an accidental cross-site binding visible.
  for (const [i,site] of sites.entries()) {
    const h = i+1;
    book.crafts[site] = [
      'box mast #295f83 .18 '+h+' .18 at 0 '+h/2+' 0',
      'orb light lamp .24 .24 .24 at 0 '+h+' 0'
    ].join('\n');
  }
  const start = materialize(book);
  const lights = start.locations.filter(p=>p.craft);
  assert.equal(lights.length,4);
  book.notes = lights.map(({site,target})=>({id:site,target,text:'Light at '+site,done:false}));
  const first = materialize(book);
  let scene = first;
  for (const ink of [horizontal,vertical,crossing,cove]) {
    const {next} = redraw(scene,ink);
    assert.equal(next.book.recipe.seed,4217);
    assert.deepEqual(next.book.recipe.ink,ink);
    assert.notDeepEqual(relief(next),relief(scene));
    assert.deepEqual(next.book.crafts,book.crafts);
    assert.deepEqual(next.book.notes,book.notes);
    for (const [i,site] of sites.entries()) {
      const mark = next.marks.find(m=>m.id===site);
      assert.equal(mark.target.object,'craft'+site[0].toUpperCase()+site.slice(1)+'/mast');
      assert.equal(mark.status,'attached');
      const [x,y,z] = next.positions[site];
      close(y,next.island.height(x,z));
      close(mark.point[0],x);
      close(mark.point[1],y+(i+1)/2);
      close(mark.point[2],z);
    }
    scene = fromJSON(next);
    sameWork(next,scene);
  }
  assert.deepEqual(scene.marks,first.marks);
  assert.equal(scene.source,first.source);
});

test('ink · invalid replacement strokes cannot partially change the work or advance its revision',()=>{
  const scene = redraw(materialize(deskExample()),cove).next;
  const saved = fromJSON(scene);
  for (const ink of [[],[[0,0]],[horizontal[0],...horizontal],[[-34,0],[34,.25]],[[0,0],[68,0]]]) {
    assert.throws(()=>preview(scene,{
      base:scene.book.revision,set:{form:'sketch',ink},crafts:{port:null}
    }));
  }
  sameWork(scene,saved);
});
