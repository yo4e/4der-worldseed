# Little L 工房で自分の作品を置く

[Worldseed](README.md) · [工房の実装と作例](lib/craft.mjs) · [設置試験](tests/craft.test.mjs) · [Little L の言語仕様](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/language.md)

**「建物」→「Little L 工房で作品を置く」** を開く。場所を選び、見本を選び、本文を直したら **「この場所に置く」** を押す。港、村、丘、白樺の庭に一つずつ置ける。島を作り直すと作品も一緒に引っ越す。

## 紙提灯の色を変える

「紙提灯」の3行目を次の一行に変えると、提灯の紙が空色になる。元の `lamp` は発光する素材。色番号に替えると夜の見え方も変わる。

```text
orb paper #67ceea .43 .48 .43 at 0 1.52 0
```

`orb` が楕円体、`paper` が部位の名前、続く色の後の三つの数が半径、`at` の後は位置。長さは m、上向きは +Y。角度は度で書く。

| 見本 | 書き換えてみるところ | 本文の大きさ | 島に加わる三角形 |
| --- | --- | ---: | ---: |
| 紙提灯 | `hoop belt` の赤い帯を `brass` にして金色へ | 271 B | 488 |
| 製図机 | `tri cloth #198a9f` の青緑を `#e8512c` にして朱色のパラソルへ | 1,089 B | 500 |
| 潮の花 | `ring outer 8` を `ring outer 12` にして外側の花びらを増やす | 458 B | 3,360 |

一つの作品に何個も形を入れられる。たとえば港に次の五行を置くと、四本の脚の上に小さな丸テーブルができる。

```text
ring feet 4 .43
  rod leg #315c67 .068 .05 .76
end
rod top #e29a51 .68 .68 .083 at 0 .76 0
orb bowl #e8efda .19 .076 .19 at 0 .908 0
```

同じ場所で「この場所に置く」を押すと先の作品を差し替える。「取り外す」でその場所の作品を消せる。別の端末にも持っていきたいときは「保存と共有」で島の JSON を保存する。設定だけの共有リンクには作品が入らない。

## 書けるものと制限

- 工房が作品をひとまとめに包み、場所を決める。入力欄には **図形の本文だけ** を書く。`little 1` は省く。`box`、`orb`、`rod`、`hoop`、`tri`、`group`、`row`、`ring`、`scatter`、既存の定義への `use` を使える。`group` と繰り返しは最後に `end` が必要。
- 部位名は英字始まりの英数字、ハイフン、下線で48文字以内。同じ階層では重複できない。`//` から行末まではコメント。色は `#rrggbb` または島の素材名。例として `cream`、`red`、`paint`、`oak`、`brass`、`lamp` がある。[島の建築](BUILDINGS.md)の定義を使って `use vase pot` と一行で花鉢を置いてもよい。
- `def`、`mat`、`edit`、種・空・地面・視点などの世界設定は使えない。工房で付けたグループを途中で閉じる記述も拒否する。作品に一個以上の形が必要。
- 一作品の上限は **UTF-8 で 8,000 B、幅 3 m、奥行 3 m、高さ 5 m、8,000 三角形**。コメントも容量に含む。形の大きさは時刻0の島に展開した頂点の範囲で判定する。動きを含む記述は島では基本的に時刻0の形が映る。詳しくは[描画器の対応範囲](BUILDINGS.md#描画器をつなぐとき)を参照。
- 建物、空の追加物、工房の全作品、追加編集を合わせた Little L にも 65,536 B、2,048行、展開後8,192ノードなどの上限がある。島での描画は合計60,000三角形まで。小さな本文でも、繰り返しを重ねると全体の上限に達することがある。

## 外部の AI やプログラムから置く

Worldseed の現在の版が 0 のとき、次の JSON で丘に小さな道しるべを立てられる。`base` には取得した版を使う。版が進んだら現在の作品を読み直し、対象の場所を確認する。

```json
{
  "base": 0,
  "crafts": {
    "hill": "rod post timber .065 .05 1.68\nbox sign #128579 1.12 .39 .09 at 0 1.36 0"
  }
}
```

位置のキーは港 `port`、村 `village`、丘 `hill`、庭 `garden`。変更したい場所だけを入れる。差分で `null` を指定した場所は取り外す。作品はそれぞれ `craftPort`、`craftVillage`、`craftHill`、`craftGarden` というグループに入る。この例の板は `craftHill/sign` という展開 ID を持つ。作品への追加編集 `ops` も残している場合、対象を取り外すと既存の編集が成立しないことがある。追加編集も見直す。

**共有する範囲に注意。** AI に渡す「状態」には工房の本文とコメントも入る。個人的なメモはしおりに書き分ける。

### 独立して使う

Node.js 22 でリポジトリの直下から実行する。`craftLayer` の第3引数には工房を追加する前の Little L を渡す。これで島と同じ乱数の種、素材、定義、家の配置を使える。

```sh
node --input-type=module <<'JS'
import { recipe } from './lib/recipe.mjs'
import { generateIsland } from './lib/island.mjs'
import { buildings } from './lib/buildings.mjs'
import { craftLayer, samples } from './lib/craft.mjs'
import { compile } from './lib/little.mjs'

const r = recipe({ seed: 4217, form: 'bay', relief: 1 })
const island = generateIsland(r)
const base = buildings(island, r)
const layer = craftLayer(island, {
  port: samples.kiosk,
  garden: samples.sculpture
}, base)
const world = compile(base + layer.source)
console.log(layer.positions, world.bytes)
JS
```

戻り値の `source` は末尾に連結するための文字列。`positions` は各作品の水平な外接矩形の中心直下にある地面の XYZ。作品を見に行くときに使える。入力の図形が片側に偏っている場合などは、位置合わせ後のグループ原点とは異なる。第3引数を省略すると、同じ島に種1・夏・風車・赤瓦の仮の建築を作って計算する。`~` や `scatter` を使うなら実際の建築を渡す。

## どこに置くか

設置先の周囲を 25 cm 刻みで調べる。港では桟橋と船、庭ではベンチと三本の木、丘では塔と回る羽根、村では三軒の外壁と戸口の範囲を避ける。残った候補を道からの距離、地面の高低差、場所ごとに決めた目安の位置からの距離で比較する。受け取った記述を島の三角形に展開し、その最下点を設置先の中心の地面高に合わせる。

地形の変更で設置し直すたびに同じ検査を行う。位置の目安は固定でも、道や敷地が変われば作品の位置は動く。小さな草花、張り出した枝、手動の `ops` で移動した物、見物する人との衝突までは検査しない。斜面では端が少し浮いたり埋まったりすることがある。任意の作品について障害物との完全な分離を保証する機能はない。

### 設置試験

```sh
node --test tests/craft.test.mjs
WORLDSEED_SWEEP=1 node --test tests/craft.test.mjs
```

[拡張試験](tests/craft.test.mjs)は4地形に32設定ずつ、合計128島を作る。見本ごとに各島の4地点に同時に置く。3見本 × 128島 × 4地点の **1,536件すべてで位置を決められた**。各作品の水平な外接矩形を 21 × 21 点で標本化すると、道の中心までの最短距離は約 1.027 m、設置位置の中心との高低差は最大約 1.47 cm だった。これらは同梱の見本についての測定値で、すべての作品への保証値ではない。
