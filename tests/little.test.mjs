import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bind, resolve } from '../lib/anchor.mjs';
import {
  World, compile, littleParts, prepareLittle, previewLittle, projectLittle, tintLittle
} from '../lib/little.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = 'vendor/little-l/worlds/';
const regular = folder + 'harbor.ll';
const detailed = folder + 'harbor-detailed.ll';
const harbor = readFileSync(root + regular, 'utf8');
const precise = readFileSync(root + detailed, 'utf8');
const cap = 'pier/pairs[2]/r/cap';
const color = '#6ddaff';
const part = (source, id = cap) => littleParts(source).find(p => p.object === id);
const patch = (...ops) => ({ base: 0, ops });
const set = (path, code) => ({ op: 'set', path, code });
const add = code => ({ op: 'add', path: '', code });
const close = (actual, expected) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((x,i) => assert.ok(Math.abs(x - expected[i]) < 0.00001, x + ' ≠ ' + expected[i]));
};

test('public harbor models distinguish one edit from a shared definition and shared paint', () => {
  for (const [source, dims, wallCount, primitives, exposed] of [
    [harbor, '.085 .085', 27, 467, 467],
    [precise, '.09 .089', 22, 1531, 1530]
  ]) {
    assert.equal(compile(source).nodes.filter(n => n.mat).length, primitives);
    assert.equal(littleParts(source).length, exposed);
    const wall = patch(set('@mat/wall', 'mat wall ' + color + ' matte'));
    const shared = patch(set('post/cap', 'rod cap ' + color + ' ' + dims + ' .10 at 0 1 0'));
    const single = tintLittle(source, cap, color);
    assert.deepEqual(single, patch(add('edit ' + cap + ' tint ' + color)));
    for (const [change, count] of [[wall, wallCount], [shared, 10], [single, 1]]) {
      const result = previewLittle(source, change);
      assert.equal(result.revision, 1);
      assert.equal(result.changed.length, count);
      assert.ok(result.changed.includes(cap));
      assert.deepEqual([result.added, result.removed, result.settings], [[], [], []]);
      const world = new World(source);
      assert.equal(world.apply(change).source, result.source);
      assert.equal(world.scene.nodes.find(n => n.id === cap).mat[0], color);
    }
  }
});

test('same ID and position but a new cap shape is held until the user decides', () => {
  const old = part(harbor);
  const target = JSON.parse(JSON.stringify(bind(old)));
  const next = part(precise);
  close(old.path[0], [2.207689, 1.04, 4.110522]);
  assert.deepEqual(old.path, next.path);
  assert.deepEqual(resolve(target, [next]), {status: 'shape', point: null});
  const tinted = previewLittle(harbor, tintLittle(harbor, cap, color));
  assert.deepEqual(resolve(target, littleParts(tinted.source)), {status: 'attached', point: old.path[0]});
  assert.equal(resolve(target, littleParts(tinted.source, 'another-place')).status, 'missing');
});

test('adding earlier siblings cannot change identity through numeric parent indices', () => {
  const extra = harbor.replace('group pier at', 'box before #ffaa00 1 1 1\ngroup pier at');
  const diff = previewLittle(harbor, { base: 0, source: extra });
  assert.deepEqual(diff.changed, []);
  assert.deepEqual(diff.added, ['before']);
  assert.deepEqual(diff.removed, []);
  assert.deepEqual(part(harbor), part(extra));
});

test('native edit preserves hide, move, inline comments, and the previous revision', () => {
  const id = 'a';
  const before = 'little 1\norb a #aaaaaa 1 1 1\nedit a move .000001 0 -2 hide // keep this\n';
  assert.deepEqual(littleParts(before), []);
  const first = tintLittle(before, id, color, 7);
  assert.deepEqual(first, {base: 7, ops: [set('@edit/a', 'edit a move .000001 0 -2 hide tint #6ddaff // keep this')]});
  const result = previewLittle(before, first, 7);
  assert.deepEqual(result.changed, ['a']);
  assert.equal(result.revision, 8);
  const again = previewLittle(result.source, tintLittle(result.source, id, '#112233', 8), 8);
  assert.match(again.source, /move \.000001 0 -2 hide tint #112233 \/\/ keep this/);
  assert.equal(littleParts(again.source).length, 0);
  const same = tintLittle(again.source, id, '#112233', 9);
  assert.deepEqual(previewLittle(again.source, same, 9).changed, []);
  assert.throws(() => previewLittle(before, first, 8), { code: 'CONFLICT' });
});

test('ancestor movement and animation propagate, near is not deletion, hide holds', () => {
  const source = 'little 1\ngroup arm near 1 at 2 0 0 spin 0 90 0\n orb bead #ff9933 1 1 1 at 0 0 3\nend\n';
  const model = prepareLittle(source, 'lobby');
  const initial = model.at()[0];
  const target = bind(initial);
  close(initial.path[0], [2, 0, 3]);
  close(resolve(target, model.at(1)).point, [5, 0, 0]);
  close(initial.path[0], [2, 0, 3]);
  const moved = previewLittle(source, patch(add('edit arm move 0 5 0')));
  assert.deepEqual(moved.changed, ['arm/bead']);
  close(resolve(target, littleParts(moved.source, 'lobby', 1)).point, [5, 5, 0]);
  const hidden = previewLittle(source, patch(add('edit arm hide')));
  assert.deepEqual(hidden.changed, ['arm/bead']);
  assert.deepEqual(resolve(target, littleParts(hidden.source, 'lobby')), {status: 'missing', point: null});
  const removed = previewLittle(source, patch({op: 'remove', path: 'arm'}));
  assert.deepEqual(removed.removed, ['arm/bead']);
  assert.throws(() => model.at(NaN));
});

test('a nested use with new provenance or ancestry scale is held even when IDs survive', () => {
  const base = [
    'little 1', 'def first', 'orb bead #aaaaaa 1 1 1', 'end',
    'def second', 'orb bead #aaaaaa 1 1 1', 'end',
    'def poles', 'row row 2 1 0 0', 'use unit first', 'end', 'end',
    'ring around 4 2', 'use pole poles', 'end'
  ].join('\n');
  const selection = 'around[3]/pole/row[1]/unit/bead';
  const target = bind(part(base, selection));
  for (const replacement of [
    base.replace('use unit first', 'use unit second'),
    base.replace('use pole poles', 'use pole poles scale 1 2 1'),
    base.replace('orb bead', 'box bead')
  ]) {
    assert.equal(resolve(target, littleParts(replacement)).status, 'shape');
    assert.equal(previewLittle(base, {base: 0, source: replacement}).changed.length, 8);
  }
});

test('non-geometry settings are reported separately, a no-op is not a visible effect', () => {
  const source = 'little 1\nbox hut #ff0000 1 1 1';
  const sky = previewLittle(source, patch(add('sky #ffccd0 #ffaacc')));
  assert.deepEqual(sky.settings, ['sky']);
  assert.deepEqual(sky.changed, []);
  assert.deepEqual(previewLittle(source, tintLittle(source, 'hut', '#FF0000')).changed, []);
});

test('invalid IDs, source injection and broken operations fail before a candidate escapes', () => {
  const source = 'little 1\ngroup g\nbox b #ffffff 1 1 1\nend';
  for (const id of ['g', 'g/missing', 'g/b tint #000000\nedit g/b', '']) {
    assert.throws(() => tintLittle(source, id, color));
  }
  for (const bad of ['#12', '#aabbcc\nedit g hide', '#gggggg', ['#ffcc00']]) {
    assert.throws(() => tintLittle(source, 'g/b', bad));
  }
  assert.throws(() => previewLittle(source, patch(add('edit g hide'), add('edit wrong hide'))));
  assert.throws(() => previewLittle(source, patch(add('edit g hide')), -1));
  assert.equal(littleParts(source).length, 1);
});

test('Classic projection uses CSS pixels, a top-left origin and clip planes', () => {
  const view = [0, 0, 5, 0, 0, 0];
  assert.deepEqual(projectLittle([0, 0, 0], view, 600, 400), [300, 200]);
  close(projectLittle([1, 1, 0], view, 600, 400), [384.8, 115.2]);
  for (const point of [[4, 0, 0], [0, 0, 10], [0, 0, 4.99], [0, 0, -600]]) {
    assert.equal(projectLittle(point, view, 600, 400), null);
  }
  close(projectLittle(part(harbor).path[0], [3.7,1.63,8.5,1.38,1.15,3.16], 1080, 640),
    [595.45354955, 350.37536115]);
});

test('CLI pipes work without writing the original or assuming a matching revision', () => {
  const cli = (args, input) => spawnSync(process.execPath, ['little-cli.mjs', ...args],
    { cwd: root, input, encoding: 'utf8' });
  const run = (args, input) => {
    const r = cli(args, input);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const target = run(['inspect', regular, cap]);
  assert.equal(JSON.parse(run(['follow', detailed, '-'], target)).status, 'shape');
  const patchText = run(['tint', regular, cap, color, '7']);
  const report = JSON.parse(run(['preview', regular, '-', '7'], patchText));
  assert.deepEqual(report.changed, [cap]);
  assert.equal(report.revision, 8);
  const applied = run(['apply', regular, '-', '7'], patchText);
  assert.deepEqual(JSON.parse(run(['inspect', '-', cap], applied)), JSON.parse(target));
  const stale = cli(['apply', regular, '-', '8'], patchText);
  assert.equal(stale.status, 1);
  assert.equal(stale.stdout, '');
  assert.match(stale.stderr, /CONFLICT/);
  assert.equal(readFileSync(root + regular, 'utf8'), harbor);
});
