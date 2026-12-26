# 白樺のどこに札を戻すか

[Worldseed｜4der向け実験プロトタイプ](README.md)　·　[アダプター](lib/birch.mjs)　·　[固定標本と試験](tests/birch.test.mjs)　·　[設計の背景](ANCHORS.md)

Petite Tomatoes の[湖畔の白樺林](https://yo4e.github.io/PetiteTomatoes/lake/?forest=birch#grove)では、遠くからも近くからも同じ木の骨格を使う。そこで、低い主枝を `main`、ほかの主枝を `bough/0` から `bough/28` と呼び、**枝の根元から先端までの長さに対する比率**で位置を表す。表示用の頂点を手放しても、生成条件からこの折れ線を作り直せる。

## 移動してから結び直す

次の例は Node.js 22 でリポジトリ直下から実行できる。木の位置を X 方向に 1 m 動かすと、札も同じだけ動く。次に種だけを変えると、札を保留する。

```sh
node --input-type=module <<'JS'
import { birchParts } from './lib/birch.mjs'
import { bind, resolve } from './lib/anchor.mjs'

const tree = {
  id: 'bench', seed: 20261224, h: 8, individual: false,
  x: -4.44, y: 0.5701543654659348, z: 15.54, yaw: 0
}
const branch = birchParts(tree).find(p => p.part === 'bough/13')
const saved = JSON.stringify(bind(branch, 0.375))
const moved = { ...tree, x: tree.x + 1 }
for (const t of [tree, moved, { ...moved, seed: 9 }]) {
  console.log(resolve(JSON.parse(saved), birchParts(t)))
}
JS
```

| 状態 | 結果 | 札の世界座標（m、概数） |
| --- | --- | --- |
| ベンチの隣 | `attached` | −4.1867, 6.1015, 16.0587 |
| 1 m 動かしたあと | `attached` | −3.1867, 6.1015, 16.0587 |
| 同じ ID で別の種を使用 | `shape` | `null` |

## 入力と照合の約束

`birchParts(tree, space = 'lake')` は一本の木から30件の部位を作る。複数の木を一度に扱う場合は `trees.flatMap(t => birchParts(t, 'lake'))` と書く。

| 項目 | 意味 |
| --- | --- |
| `space`, `tree.id` | 世界と個体の固定 ID。空白だけの値を除く、各 2,048 UTF-16 コード単位以内の文字列。初回にホストが割り当てて保存する。 |
| `seed`, `h`, `individual` | 符号なし32ビット整数の種、正の有限な高さパラメーター、個体差をつけるかの真偽値。順に JSON 配列にして `shape` に保持する。 |
| `x`, `y`, `z`, `yaw` | 有限値。局所座標を +Y 軸まわりに右手系で回転し、`[x, y + 0.1, z]` m 平行移動する。`yaw` はラジアンで、省略時は 0。0.1 m は[上流の根元の補正](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/grove.js#L37-L43)。 |
| `version`, `part`, `path` | 版は `petite-birch/2f920a0`。部位名ごとに世界座標の折れ線を返す。`main` は7点、その他は各8点。`bind` の保存対象に折れ線は含まれない。 |

[元の林](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/world.js#L140-L151)では、初期の根元座標から種を求める。移植するときは、初回に求めた `seed` を保持したまま位置を編集する。種だけを ID に使ったり、配列の並べ替えに合わせて ID を振り直したりすると、別個体との区別がつかなくなる。

### どこまで戻せるか

* 木の移動・回転、色だけの変更、ほかの木の追加・置換・並べ替えには追従する。一致候補が複数あれば保留する。部位名の割り当てを変える場合は版を進める。
* 基準木では `individual: false` のため高さ入力が無視される。個体モードでも一部の高さは同じ値に制限される。いずれも入力に差があれば保留する設計のため、**見た目が同じでも確認が必要になる**。逆に ID・部位・版・入力をすべて再使用して意味だけを変えた置換は検出できない。
* 札の位置は折れ線上の点。上流の[遠景](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/grove.js#L52-L59)は節の一部を間引き、[近景](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/birch.js#L253-L259)は節間を曲線でつなぐ。途中の点は描かれた枝の中心からずれる場合がある。樹皮表面、葉、風による変形、枝の切断や接ぎ木は追跡しない。
* 低水準の `birchForm(seed, tree)` からは原点を根元とする局所座標の `main` や `bough(j).points`、幹の `axis(y)` と `radius(y)` も取得できる。描画側で同じ骨格を使うときに便利だ。

## 照合結果と再現

`node --test tests/birch.test.mjs` で、上流の林の先頭三本から採った固定値、移動・回転・再訪・置換・入力変更・重複などを確認できる。固定値の位置比較は各軸の差が 10⁻¹¹ m 未満を条件とした。

さらに Node.js 22.23.4 の同一プロセスで、[上流の固定版](https://github.com/yo4e/PetiteTomatoes/tree/2f920a070b2eaa2bebbd5113287ca07e61a9579d)と全数照合した。種 20261224 の林で回転を加えず、**476本、14,280枝、113,764点**の世界座標がすべて一致した。別の実行環境でのビット単位の一致、画像や描画性能はこの試験の対象外。

別途、ヘッドレス Chrome 159.0.8154.113 でローカルの ES モジュールを読み込んだ。同じブラウザ内で上流の全点と一致し、各枝の長さの 37.5% の点に結んだ札 14,280 件を一件ずつ JSON に保存して復元できた。各木の X 座標に 1 m を加えて枝を逆順に渡したところ、全件が `attached` となり、札の X 座標の移動量と 1 m との差は各 10⁻¹¹ m 以下だった。ブラウザ試験はモジュール単体の検証で、以下のコマンドは Node.js での座標照合を再現する。

手元に固定版がある場合、次の任意試験で再現できる。`PETITE` に上流リポジトリのパスを指定する。上流の3ファイルをこの検証用プロセスだけで読み込む。

```sh
PETITE=../PetiteTomatoes node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { birchParts } from './lib/birch.mjs'

for (const name of ['generator', 'lake/birch', 'lake/world']) {
  await import(pathToFileURL(resolve(process.env.PETITE, 'docs', name + '.js')))
}
const trees = LakeWorld(20261224, true).trees
let branches = 0, points = 0
for (const [i,t] of trees.entries()) {
  const ref = BirchForm(t.seed, t)
  const paths = [ref.main, ...Array.from({length:29}, (_,j) => ref.bough(j).points)]
  const parts = birchParts({ ...t, id:'tree-' + i })
  assert.deepEqual(parts.map(p => p.path), paths.map(path =>
    path.map(([x,y,z]) => [t.x + x, t.y + 0.1 + y, t.z + z])))
  branches += parts.length
  points += parts.reduce((n,p) => n + p.path.length, 0)
}
assert.deepEqual([trees.length, branches, points], [476, 14280, 113764])
console.log('OK', trees.length, branches, points)
JS
```

## 出典と変更点

[Petite Tomatoes](https://github.com/yo4e/PetiteTomatoes/tree/2f920a070b2eaa2bebbd5113287ca07e61a9579d) の [RockRecipe.sample](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/generator.js#L4-L11) と [BirchForm](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/birch.js#L1-L43) を [ES モジュール](vendor/petite/birch-form.mjs)に抜き出した。関数の参照をモジュール内で閉じ、グローバル変数の追加や Worker の初期化を省いた。骨格の計算式は維持した。世界座標への回転、部位名と照合条件の付与は Branchmark 側で行う。

Copyright (c) 2026 Yoshie Yamada · [MIT License](vendor/petite/LICENSE)
