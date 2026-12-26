import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { along, audit, bind, createResolver, resolve } from '../lib/anchor.mjs';
import { compare, grades, methods, table } from '../examples/comparison.mjs';

const piece = (overrides = {}) => ({
  space: 'lake', object: '白樺', part: '枝/2', version: 'v1', shape: 'seed=3',
  path: [[0, 0, 0], [3, 4, 0], [3, 4, 15]],
  ...overrides
});
const original = piece();
const target = bind(original, 0.5);

test('along · arc length, repeated points, corners, endpoint and reversal', () => {
  const [a, b, c] = original.path; // lengths 5 and 15
  const paths = [[a,b,c], [a,a,b,b,c,c], [a,b,[3,4,3],[3,4,14],c]];
  for (const path of paths) {
    for (const [u, expected] of [
      [0,a], [0.125,[1.5,2,0]], [0.25,b], [0.5,[3,4,5]], [1,c]
    ]) {
      assert.deepEqual(along(path, u), expected);
      assert.deepEqual(along([...path].reverse(), 1 - u), expected);
    }
  }
  assert.deepEqual(along([b], 0.4), b);
  assert.deepEqual(along([b,b,b], 1), b);
  assert.deepEqual(resolve(bind(original), [original]), {status:'attached', point:a});
});

test('along and bind · reject malformed and non-finite coordinates, ratios and length overflow', () => {
  for (const path of [
    null, [], [null], [[1,2]], [[1,2,3,4]], [[0,1,Infinity]], [[0,'1',0]],
    [[0,0,0],[0,NaN,2]], [new Array(3)], new Array(1)
  ]) {
    assert.throws(() => along(path, 0), TypeError);
    assert.throws(() => bind(piece({path})), TypeError);
    assert.throws(() => createResolver([original, piece({path})]), TypeError);
  }
  const max = Number.MAX_VALUE;
  assert.throws(() => along([[max,0,0],[-max,0,0]], 0.5), RangeError);
  for (const u of [-1e-10, 1 + Number.EPSILON, NaN, Infinity, '0', null, true]) {
    assert.throws(() => along(original.path, u), RangeError);
    assert.throws(() => bind(original, u), RangeError);
    assert.throws(() => resolve({...target, u}, []), RangeError);
  }
  assert.throws(() => resolve({...target, u:undefined}, []), RangeError);
});

test('identity · reject absent, blank, non-string and oversized fields on both sides', () => {
  for (const field of ['space','object','part','version','shape']) {
    const limit = field === 'shape' ? 16384 : 2048;
    const valid = piece({[field]:'z'.repeat(limit)});
    assert.equal(resolve(bind(valid), [valid]).status, 'attached');
    for (const value of [undefined, null, 1, {}, [], '', ' 　\n', 'z'.repeat(limit + 1)]) {
      const invalid = {[field]:value};
      assert.throws(() => bind(piece(invalid)), TypeError);
      assert.throws(() => createResolver([piece(invalid)]), TypeError);
      assert.throws(() => resolve({...target, ...invalid}, []), TypeError);
    }
  }
});

test('identity · keys with delimiters, special property names and Unicode stay distinct', () => {
  const parts = [
    ['a/b', 'c', 'd'], ['a', 'b/c', 'd'], ['a', 'b', 'c/d'],
    ['__proto__', 'toString', 'constructor'], ['a', 'b\u0000c', 'd"e'],
    ['lake', 'é', '🍂'], ['lake', 'e\u0301', '🍂']
  ].map(([space,object,part], i) => piece({space,object,part,path:[[i,1,0]]}));
  const lookup = createResolver([...parts].reverse());
  parts.forEach((p, i) => assert.deepEqual(lookup(bind(p)), {status:'attached', point:[i,1,0]}));
});

test('resolution · duplicates always hold, even when exactly one matches version and shape', () => {
  const changed = piece({version:'v2', shape:'seed=7'});
  const reseeded = piece({shape:'seed=7'});
  for (const parts of [[original, original], [changed, original], [original, changed, reseeded]]) {
    assert.deepEqual(resolve(target, parts), {status:'ambiguous', point:null});
  }
  assert.deepEqual(resolve(target, [changed]), {status:'version', point:null});
  assert.deepEqual(resolve(target, [reseeded]), {status:'shape', point:null});
  assert.deepEqual(resolve(target, []), {status:'missing', point:null});
});

test('snapshot · editing input or a returned position cannot move an indexed mark', () => {
  const mutable = piece(), saved = bind(mutable, 1);
  const lookup = createResolver([mutable]);
  mutable.object = 'other';
  mutable.path[2][1] = 400;
  mutable.path.length = 1;
  const first = lookup(saved);
  assert.deepEqual(first.point, [3,4,15]);
  first.point[0] = 99;
  assert.deepEqual(lookup(saved).point, [3,4,15]);
  assert.equal(resolve(saved, [mutable]).status, 'missing');
});

test('snapshot · serialization and audit do not need a body, color or drawing data', () => {
  const descriptor = {...piece(), tint:'pink', get body() { throw Error('Private note was read'); }};
  const saved = JSON.parse(JSON.stringify(bind(descriptor, 0.5)));
  assert.deepEqual(saved, {
    space:'lake', object:'白樺', part:'枝/2', version:'v1', shape:'seed=3', u:0.5
  });
  const annotated = {...saved, get body() { throw Error('Private note was read'); }};
  assert.deepEqual(audit([annotated], [descriptor], [original]), [{
    from:{status:'attached', point:[3,4,5]}, to:{status:'attached', point:[3,4,5]},
    change:'kept', distance:0
  }]);
});

test('audit · multiple independent outcomes preserve target order, reasons and distance', () => {
  const marks = ['kept','moved','held','restored','absent'].map(object => piece({object}));
  const [keep, move, lose, back] = marks;
  const before = [lose, keep, move];
  const after = [back, {...move, path:[[6,8,5]]}, {...lose, shape:'new'}, keep];
  const saved = marks.map(p => bind(p, 0.5));
  const result = audit(saved, before, after);
  assert.deepEqual(result.map(r => [r.change,r.from.status,r.to.status,r.distance]), [
    ['kept','attached','attached',0],
    ['moved','attached','attached',5],
    ['held','attached','shape',null],
    ['restored','missing','attached',null],
    ['held','missing','missing',null]
  ]);
  assert.equal(audit(saved, before, after, 5)[1].change, 'kept');
  assert.equal(audit(saved, before, after, 4.999)[1].change, 'moved');
  const at = x => [piece({path:[[x,0,0]]})];
  assert.throws(() => audit([target], at(Number.MAX_VALUE), at(-Number.MAX_VALUE)), RangeError);
  for (const epsilon of [-1, NaN, Infinity, '0']) {
    assert.throws(() => audit([], [], [], epsilon), RangeError);
  }
});

test('comparison · all outcomes, including the guaranteed false match, are reproducible', () => {
  const rows = compare();
  assert.deepEqual(rows, compare());
  assert.equal(rows.filter(row => row.expected).length, 11);
  assert.equal(rows.filter(row => !row.expected).length, 9);
  const totals = methods.map((_, i) => grades.map(g => rows.filter(r => r.scores[i] === g).length));
  assert.deepEqual(totals, [[8,0,12,0], [8,1,10,1], [10,5,4,1], [9,8,1,2]]);
  assert.deepEqual(rows.filter(r => r.scores[3] === '過剰').map(r => r.id), [18,19]);
  assert.deepEqual(rows[0].points, rows[19].points);
  assert.deepEqual(rows[19].scores, Array(4).fill('誤接続'));
  assert.deepEqual(rows[10].points, rows[18].points);
  assert.deepEqual(rows.filter(r => !r.expected).slice(0,8).map(r => r.status),
    ['missing','missing','shape','shape','missing','missing','version','ambiguous']);
  const doc = readFileSync(new URL('../COMPARISON.md', import.meta.url), 'utf8');
  assert.ok(doc.includes(table(rows)), 'Re-run node examples/comparison.mjs and update the published tables.');
});
