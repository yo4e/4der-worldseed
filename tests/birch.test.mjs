import test from 'node:test';
import assert from 'node:assert/strict';
import { birchForm, birchParts } from '../lib/birch.mjs';
import { bind, resolve } from '../lib/anchor.mjs';

// LakeWorld(20261224, true).trees.slice(0, 3), with IDs assigned for these tests.
// Positions below are independent fixtures from unmodified Petite Tomatoes 2f920a0.
const trees = [
  { id:'west', seed:2518490854, h:11.8, individual:true, x:-7.06, y:0.3596603599075384, z:12.6 },
  { id:'bench', seed:20261224, h:8, individual:false, x:-4.44, y:0.5701543654659348, z:15.54 },
  { id:'east', seed:2371224324, h:9.8, individual:true, x:5.25, y:-0.009786480572718664, z:15.02 }
].map(Object.freeze);
const [west, bench, east] = trees;
const expected = [
  {
    main4: [-0.8786683085999324, 3.1080113859847454, -0.47923034501183415],
    tip28: [-1.5098166267673747, 11.335096527159427, -0.34274756716738575],
    mark13: [-7.487144010719123, 7.324164599062907, 11.953933530045118]
  },
  {
    main4: [0.88, 2.22, 0.48],
    tip28: [0.8251620900762575, 8.636608769757299, 0.159729328544353],
    mark13: [-4.186673627343569, 6.101535582125466, 16.05865534269762]
  },
  {
    main4: [1.2655883990463639, 2.596784327992766, -0.12115260721976054],
    tip28: [1.6044319757626986, 9.71080967528982, -0.4870171232265626],
    mark13: [6.183115313086794, 6.173787481639642, 15.495931285930986]
  }
];

const scene = list => list.flatMap(t => birchParts(t));
const saved = trees.map(t => bind(birchParts(t).find(p => p.part === 'bough/13'), 0.375));
function close(point, ref) {
  assert.equal(point.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(point[i] - ref[i]) < 1e-11, point + ' vs ' + ref);
  }
}

test('Petite Tomatoes · main, bough tips and arc-length positions match the upstream grove', () => {
  for (const [i, t] of trees.entries()) {
    const form = birchForm(t.seed, t), parts = birchParts(t);
    close(form.main[4], expected[i].main4);
    close(form.bough(28).points.at(-1), expected[i].tip28);
    assert.equal(parts.length, 30);
    for (const [j, p] of parts.entries()) {
      assert.equal(p.part, j === 0 ? 'main' : 'bough/' + (j - 1));
      assert.equal(p.path.length, j === 0 ? 7 : 8);
      assert.equal(p.space, 'lake');
      assert.equal(p.object, t.id);
      assert.equal(p.version, 'petite-birch/2f920a0');
      assert.deepEqual(JSON.parse(p.shape), [t.seed, t.h, t.individual]);
    }
    close(resolve(saved[i], parts).point, expected[i].mark13);
  }
  close(birchParts(bench)[0].path[4], [-3.56, 2.890154365465935, 16.02]);
});

test('Petite Tomatoes · discard paths, serialize, reorder and revisit all three trees', () => {
  const targets = JSON.parse(JSON.stringify(saved));
  assert.ok(targets.every(p => !('path' in p)));
  const parts = scene([east, west, bench]).reverse();
  for (const [i, target] of targets.entries()) {
    assert.deepEqual(resolve(target, []), { status:'missing', point:null });
    const hit = resolve(target, parts);
    assert.equal(hit.status, 'attached');
    close(hit.point, expected[i].mark13);
  }
});

test('Petite Tomatoes · +Y rotation and translation affect only the moved tree', () => {
  const moved = { ...bench, yaw:Math.PI / 2, x:7, y:2, z:-4 };
  const after = scene([west, moved, east]);
  const [x, y, z] = expected[1].mark13;
  close(resolve(saved[1], after).point, [7 + z - bench.z, 2 + y - bench.y, -4 - x + bench.x]);
  close(birchParts(moved)[0].path[4], [7.48, 4.32, -4.88]);
  for (const i of [0, 2]) close(resolve(saved[i], after).point, expected[i].mark13);
});

test('Petite Tomatoes · replacing one tree holds only its own marks', () => {
  const replacement = { ...west, seed:east.seed, h:east.h };
  const after = scene([bench, east, replacement]);
  assert.deepEqual(resolve(saved[0], after), { status:'shape', point:null });
  for (const i of [1, 2]) close(resolve(saved[i], after).point, expected[i].mark13);
  const renamed = scene([bench, { ...west, id:'new' }, east]);
  assert.deepEqual(resolve(saved[0], renamed), { status:'missing', point:null });
  const dup = scene([west, replacement]);
  assert.deepEqual(resolve(saved[0], dup), { status:'ambiguous', point:null });
});

test('Petite Tomatoes · height and individual mode are inputs even when the seed is unchanged', () => {
  for (const patch of [{ h:11.3 }, { individual:false }, { seed:west.seed + 1 }]) {
    const parts = birchParts({ ...west, ...patch });
    assert.notDeepEqual(parts[14].path, birchParts(west)[14].path);
    assert.deepEqual(resolve(saved[0], parts), { status:'shape', point:null });
  }
  // A deliberate conservative hold. The reference tree ignores h.
  const samePath = birchParts({ ...bench, h:8.5 });
  assert.deepEqual(samePath[14].path, birchParts(bench)[14].path);
  assert.deepEqual(resolve(saved[1], samePath), { status:'shape', point:null });
});

test('Petite Tomatoes · another space or a new generator version needs an explicit choice', () => {
  assert.deepEqual(resolve(saved[1], birchParts(bench, 'hill')), { status:'missing', point:null });
  const next = birchParts(bench).map(p => ({ ...p, version:'other' }));
  assert.deepEqual(resolve(saved[1], next), { status:'version', point:null });
});

test('Petite Tomatoes · reject invalid recipe inputs before implicit numeric conversions', () => {
  for (const patch of [
    { seed:-1 }, { seed:2**32 }, { seed:1.5 }, { h:0 }, { h:'8' }, { individual:1 },
    { x:NaN }, { y:Infinity }, { z:null }, { yaw:'0' }, { id:' ' }, { id:'a'.repeat(2049) }
  ]) assert.throws(() => birchParts({ ...west, ...patch }));
  assert.throws(() => birchParts(west, ''));
  for (const seed of [0, 0xffffffff]) assert.equal(birchParts({ ...west, seed }).length, 30);
});
