# Little L の一個に札を残す

[概要](README.md) · [設計の背景](ANCHORS.md) · [アダプター](lib/little.mjs) · [試験](tests/little.test.mjs)

[灯台の島](https://yo4e.github.io/LittleL/studio.html?lang=ja&view=pier)の桟橋には杭が左右に五本ずつある。「右の三本目の先を水色に」と指示したら、ほかの九本や家の壁はそのままにしたい。ここでは、**実際の Little L の差分がどの個体に届くかを確かめ、編集後も同じ杭に札を戻せるか調べる**。このページの操作はすべて手元で完結する。

## 二つの操作で試す

Node.js 22 でリポジトリ直下から実行する。追加の依存パッケージは要らない。

```sh
world=vendor/little-l/worlds/harbor.ll
detail=vendor/little-l/worlds/harbor-detailed.ll
id='pier/pairs[2]/r/cap'

node little-cli.mjs tint "$world" "$id" '#6ddaff' |
  node little-cli.mjs preview "$world" -

node little-cli.mjs inspect "$world" "$id" |
  node little-cli.mjs follow "$detail" -
```

最初の出力は `changed` にこの一本の ID だけが入った報告。二つ目は `{"status":"shape","point":null}` で、札を保留したことを示す。精密版で同じ ID の先端を探すと、座標は通常版と同じ約 (2.208, 1.040, 4.111) m。ところが円柱の上下の半径は 85 mm と 85 mm から 90 mm と 89 mm に変わっている。同じ杭だと人が判断したら、精密版で `inspect` を実行して新しい対象を保存できる。これは慎重に判定するために生じる再確認の一例だ。

## AI が返した差分の範囲を見る

```sh
node little-cli.mjs preview "$world" - <<'JSON'
{"base":0,"ops":[{"op":"set","path":"@mat/wall","code":"mat wall #6ddaff matte"}]}
JSON
```

この変更は文法検査を通る。報告には、家の壁、破風、煙突、灯台の一部なども並ぶ。差分を捨てて最初の `tint` で作り直すと、次の Little L 形式の JSON が得られる。

```json
{"base":0,"ops":[{"op":"add","path":"","code":"edit pier/pairs[2]/r/cap tint #6ddaff"}]}
```

| 水色にした場所 | 通常版で変わった形 | 精密版で変わった形 |
| --- | ---: | ---: |
| 壁と共通の材質 `@mat/wall` | 27 | 22 |
| 杭の共通定義 `post/cap` の色 | 10 | 10 |
| 展開後の一個 `pier/pairs[2]/r/cap` | 1 | 1 |

[自動試験](tests/little.test.mjs) は両方の `.ll` を読み込み、各版の杭の寸法を維持して色だけを替え、この個数と更新後の世界を検算する。

### コマンドの使い分け

| コマンド | 標準出力 |
| --- | --- |
| `inspect WORLD.ll ID [SPACE]` | 札の対象を表す JSON。本文は含まない。 |
| `follow WORLD.ll TARGET.json [SPACE]` | `inspect` の結果を再照合した状態と位置。時刻は 0 秒。 |
| `tint WORLD.ll ID '#rrggbb' [REV]` | 既存の移動、非表示、同じ行のコメントを維持した一個用の差分。 |
| `preview WORLD.ll PATCH.json [REV]` | 更新後の版と、変更・削除・追加のあった形の ID、世界設定の変更項目。 |
| `apply WORLD.ll PATCH.json [REV]` | 更新後の `.ll` の全文。必要なら新しいファイルへリダイレクトする。 |

入力ファイル一つを `-` にすると標準入力から読める。コマンドは元ファイルに書き込まない。検証失敗時は標準エラーと終了コード 1 で知らせる。札の保留は正常な照合結果なので終了コード 0。自動処理は `status` も確認する。

`SPACE` は世界ごとにホストが指定する識別子で、省略時は `harbor`。無関係な世界では別の値を使う。`REV` は手元で読み込んだ世界の版で、省略時は 0。Little L の `.ll` 単体には版が付かない。進行中の世界では [外部編集の手順](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/live.md) に従って `source` と `revision` を一緒に取得する。版の衝突時は状態を読み直し、依頼に沿うか再検討する。差分の `base` だけ差し替えてはならない。

## JavaScript から使う

次の例では杭を含む桟橋全体が X 方向へ 1 m 動く。札の対象は同じまま、位置だけが動く。

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
import { bind, resolve } from './lib/anchor.mjs'
import { littleParts, previewLittle } from './lib/little.mjs'

const source = readFileSync('vendor/little-l/worlds/harbor.ll', 'utf8')
const id = 'pier/pairs[2]/r/cap'
const parts = littleParts(source)
const target = bind(parts.find(p => p.object === id))
const next = previewLittle(source, {
  base: 0, ops: [{op: 'add', path: '', code: 'edit pier move 1 0 0'}]
})
console.log(resolve(target, parts))
console.log(resolve(target, littleParts(next.source)))
JS
```

| 関数 | 戻り値と用途 |
| --- | --- |
| `littleParts(source, space = 'harbor', seconds = 0)` | 各形のローカル原点を親の変換で世界座標に移した、一点ずつの部位。 |
| `prepareLittle(source, space)` | `{scene, at}`。アニメーションでは展開したシーンを使い回し、必要な時刻の部位を `at(seconds)` で取得できる。 |
| `previewLittle(source, patch, revision = 0)` | `{source, revision, changed, removed, added, settings}`。上流の `World.apply` を独立した世界で実行し、全件成功すると結果を返す。 |
| `tintLittle(source, id, color, revision = 0)` | 個体用の差分。既存の `edit` があれば更新する。生成した差分を再検査し、対象外の変化があれば失敗する。既に同色なら変更数が 0 の場合もある。 |
| `projectLittle(point, view, width, height)` | Classic のカメラに合わせた左上原点の画面座標 `[x,y]`。画角外は `null`。他の物体による遮蔽は判定しない。 |

ブラウザで描画するには、静的 HTTP サーバーから `lib/little.mjs` の `Renderer` と `prepareLittle` を読み込む。WebGL 2 のキャンバスに対して `const renderer = new Renderer(canvas)`、`const model = prepareLittle(source)` の順に準備し、`renderer.render(model.scene, seconds, view)` で描く。桟橋の例は `view = [3.7, 1.63, 8.5, 1.38, 1.15, 3.16]`。前半が目、後半が注視点の XYZ だ。札を重ねる際は同じ秒数の `model.at(seconds)` で解決し、投影時はキャンバスの CSS 幅・高さを渡す。終了時は `renderer.dispose()` で解放する。

## 何を保証できるか

- 札は展開 ID、部位名 `origin`、版 `little-l/1`、祖先からの命令種別・参照定義名・各段階の倍率、展開後の形の数値を照合する。親の配列番号や行番号は使わない。色・移動・回転・揺れには追従する。円柱の原点は底面中心で、三角形の原点は頂点上にあるとは限らない。
- `near` で描画を省く形も照合できる。明示的な `hide` は子孫を含めて照合候補から外し、札を保留する。通常版の形は467個。精密版の1,531個のうち1個は最初から隠されているため、候補は1,530個。
- `changed` は前後の両方にある形で、上の形状情報、色・質感、祖先を含む位置・回転・動き・非表示・距離設定のいずれかが変わったものを数える。隠された形も集計する。世界の空や太陽、地面、種、視点の変更は `settings` に分ける。画素の差、影の変化、未使用の定義、自然言語の意図は検査しない。座標の省略とゼロの明示のように見た目が変わらなくても報告する場合がある。
- 同じ展開 ID と参照名、形を維持したまま別の意味に使い回すと区別できない。逆に、見た目を保ったまま定義名を変えると保留する。ホストが別個体に新しい ID を発行することが重要だ。
- `node --test tests/little.test.mjs` で検算できる。描画用の GPU は不要。形の選択、差分、位置、投影までを検査し、実ブラウザの描画結果は対象外。

## 出典と再配布

[yo4e/LittleL の固定版 9279e7e](https://github.com/yo4e/LittleL/tree/9279e7e2cabe00806e8cdaf075d62be67d8f19b0) から、言語処理と Classic の[4モジュール](vendor/little-l/src/)、[港の2作例](vendor/little-l/worlds/)、[MIT ライセンス全文](vendor/little-l/LICENSE)をそのまま同梱した。Copyright (c) 2026 Yoshie Yamada。配布時はこの表示と許諾文を保持する。Little L の記述と差分は[言語仕様](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/language.md)を参照。
