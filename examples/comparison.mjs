// Synthetic experiment. Run with Node 22 from the repository root.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { bind, resolve } from '../lib/anchor.mjs';

// A unit rise followed by a three-unit horizontal run. By construction, the
// halfway point is [x, 2, 0]. The controls and oracle never call along().
function branch(x, properties = {}, direction = 1) {
  return {
    space: 'lake', object: 'B', part: 'twig/2', version: 'v1', shape: 'seed=3,h=8',
    path: [[x, 1, -direction], [x, 2, -direction], [x, 2, 2 * direction]],
    ...properties
  };
}

const a = branch(-4, {object: 'A'}), b = branch(0), c = branch(4, {object: 'C'});
const old = [a, b, c], index = 1;
const other = branch(0, {object: 'D'});
const original = JSON.parse(JSON.stringify(bind(old[index], 0.5)));

// The second field is the experimenter's answer, unavailable to every selector:
// the x of the continuing physical branch, or null if it no longer exists.
// Each case starts from the same original scene, independently of all others.
const scenes = [
  ['同じ木を再生成', 0, [a, b, c]],
  ['隣の木の種を変更', 0, [branch(-4, {object: 'A', shape: 'seed=9,h=8'}, -1), b, c]],
  ['札のある枝を塗り替え', 0, [a, {...b, tint: 'blue'}, c]],
  ['木を移動', 2, [a, branch(2), c]],
  ['配列の先頭に一本追加', 0, [branch(-6, {object: 'D'}), a, b, c]],
  ['配列の順だけ変更', 0, [b, c, a]],
  ['二本の位置を交換', 4, [a, branch(4), branch(0, {object: 'C'})]],
  ['すぐ隣へ移動し跡地に別の木', 0.02, [a, other, branch(0.02), c]],
  ['枝を細かく分割', 0, [a, branch(0, {path: [[0,1,-1], [0,2,-1], [0,2,1], [0,2,2]]}), c]],
  ['札のある木を削除', null, [a, c]],
  ['同じ形で別 ID の木に交換', null, [a, other, c]],
  ['同じ ID で種を変更', null, [a, branch(0, {shape: 'seed=8,h=8'}, -1), c]],
  ['同じ種で高さの違う木に交換', null, [a, branch(0, {shape: 'seed=3,h=9'}, -1), c]],
  ['別空間の同名の木', null, [a, branch(0, {space: 'hill'}), c]],
  ['同じ木の別の枝', null, [a, branch(0, {part: 'twig/3'}), c]],
  ['新しい版で別の枝に交換', null, [a, branch(0, {version: 'v2'}, -1), c]],
  ['同じ ID を二本の別の木に付与', null, [a, branch(0), branch(1), c]],
  ['同じ枝のまま版だけ更新', 0, [a, branch(0, {version: 'v2'}), c]],
  ['同じ木の ID を改名', 0, [a, other, c]],
  ['全記述を流用して別の木に交換', null, [a, b, c]]
];

const point = part => [part.path[0][0], 2, 0];
const same = (p, q) => p.length === 3 && p.every((n, j) => Math.abs(n - q[j]) <= 1e-9);
const unique = matches => matches.length === 1 ? point(matches[0]) : null;
const previous = point(old[index]);

function controls(parts) {
  return [
    parts[index] ? point(parts[index]) : null,
    unique(parts.filter(p => same(point(p), previous))),
    unique(parts.filter(p => p.space === b.space && p.object === b.object && p.part === b.part))
  ];
}

function grade(actual, expected) {
  if (actual === null) return expected === null ? '保留' : '過剰';
  return expected !== null && same(actual, expected) ? '追従' : '誤接続';
}

export const methods = ['配列順', '絶対位置', 'ID', 'Branchmark'];
export const grades = ['追従', '保留', '誤接続', '過剰'];

export function compare() {
  return scenes.map(([name, x, scene], i) => {
    // Nothing that could identify an old object by JavaScript reference survives.
    const parts = JSON.parse(JSON.stringify(scene));
    const expected = x === null ? null : [x, 2, 0];
    assert.equal(new Set(parts.map(p => point(p)[0])).size, parts.length);
    if (expected) assert.ok(parts.some(p => same(point(p), expected)), name);
    const baseline = controls(parts);
    const {status, point: resolved} = resolve(original, parts);
    const points = [...baseline, resolved];
    return {id: i + 1, name, expected, points, status, scores: points.map(p => grade(p, expected))};
  });
}

export function table(rows) {
  const lines = [
    '| 方式 | 追従 | 保留 | 誤接続 | 過剰 |',
    '| --- | ---: | ---: | ---: | ---: |'
  ];
  methods.forEach((method, i) => {
    const totals = grades.map(g => rows.filter(row => row.scores[i] === g).length);
    lines.push('| ' + [method, ...totals].join(' | ') + ' |');
  });
  lines.push('', '| 番号 | 変更 | 正解 x | 配列順 | 絶対位置 | ID | Branchmark | 判定理由 |',
    '| ---: | --- | ---: | --- | --- | --- | --- | --- |');
  for (const {id, name, expected, status, scores} of rows) {
    lines.push('| ' + [id, name, expected?.[0] ?? 'なし', ...scores, status].join(' | ') + ' |');
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = compare();
  console.log(process.argv.includes('--json') ? JSON.stringify({methods, rows}, null, 2) : table(rows));
}
