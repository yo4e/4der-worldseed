#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { bind, resolve } from './lib/anchor.mjs';
import { littleParts, previewLittle, tintLittle } from './lib/little.mjs';

const usage = `Little L · Worldseed
  node little-cli.mjs inspect WORLD.ll ID [SPACE]         札の対象を JSON で出力
  node little-cli.mjs follow  WORLD.ll TARGET.json [SPACE]  追跡結果を表示
  node little-cli.mjs tint    WORLD.ll ID '#rrggbb' [REV]  一個に限定した差分を出力
  node little-cli.mjs preview WORLD.ll PATCH.json [REV]   変更の及ぶ形と設定を表示
  node little-cli.mjs apply   WORLD.ll PATCH.json [REV]   更新後の .ll を標準出力へ
SPACE の既定値は harbor。REV は入力した世界の版で既定値は 0。
入力ファイル一つに限り - で標準入力を指定できます。元ファイルは変更しません。`;

const read = path => readFileSync(path === '-' ? 0 : path, 'utf8');
const print = value => console.log(JSON.stringify(value, null, 2));
function revision(text = '0') {
  if (!/^(0|[1-9]\d*)$/.test(text)) throw new RangeError('版は 0 以上の整数です');
  return Number(text);
}

function run([command, ...args]) {
  if (!command || command === '--help' || command === '-h') return console.log(usage);
  const arity = new Map([['inspect', 2], ['follow', 2], ['tint', 3], ['preview', 2], ['apply', 2]]);
  if (!arity.has(command) || ![arity.get(command), arity.get(command) + 1].includes(args.length))
    throw new Error(usage);
  const [path, value, option, base] = args;
  if (path === '-' && value === '-') throw new Error('標準入力を二重に指定できません');
  const source = read(path);
  if (command === 'inspect') {
    const part = littleParts(source, option).find(p => p.object === value);
    if (!part) throw new Error('表示対象の形がありません ' + value);
    return print(bind(part));
  }
  if (command === 'follow') return print(resolve(JSON.parse(read(value)), littleParts(source, option)));
  if (command === 'tint') return print(tintLittle(source, value, option, revision(base)));
  const { source: next, ...report } = previewLittle(source, JSON.parse(read(value)), revision(option));
  if (command === 'apply') return process.stdout.write(next);
  print(report);
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.code === 'CONFLICT' ? 'CONFLICT  ' + error.message : error.message);
  process.exitCode = 1;
}
