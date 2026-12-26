# 丘の塔と、道を空けて建てる三軒の家

[Worldseed](README.md) · [島から Little L への変換](lib/buildings.mjs) · [描画への変換](lib/little-mesh.mjs) · [試験](tests/buildings.test.mjs)

島が決めるのは港、村、丘、庭の中心とそこへ続く道。ここから、三軒の家の敷地を選び、塔、桟橋、船、ベンチまでを一つの **Little L 1 の文章**にする。人も AI もこの文章に対して変更を提案できる。画面に映る扉と、しおりの掛かった扉は、同じ記述から生まれる。

[玄関から入る](https://yo4e.github.io/4der-worldseed/#demo=house) · [窓、室内と歩行の仕組み](INDOORS.md)

## まず扉だけ塗ってみる

Worldseed の版 0 の島で、西の家の扉を珊瑚色に変える提案。画面に出ている版が違うときは現在の世界を取得し直し、対象と既存の編集を確認する。

```json
{
  "base": 0,
  "ops": [
    { "op": "add", "path": "", "code": "edit village/west/door tint #ed654c" }
  ]
}
```

初期状態でこの変更が及ぶのは `village/west/door` の一個。色だけ変えたので扉のしおりは残る。さらに同じ扉を塗るなら `@edit/village/west/door` に `set` する。[tintLittle](LITTLE-L.md) を使えば、既に個別の指示があるときも移動や非表示を残せる。

| 触ってみる場所 | 展開 ID | 試せること |
| --- | --- | --- |
| 丘の壁と入口 | `hill/wall`、`hill/door` | 壁へのしおりは風車を灯台にすると寸法変更で保留になる。扉の寸法は共通で、塔の半径に合わせて位置が動く。 |
| 風車の羽根 | `hill/rotor/wing0/stripe` | 四枚ある帆のうち一枚の帯だけを別の色にする。 |
| 家の窓 | `village/north/right/pane` | 共通定義 `window/pane` の利用箇所の一つ。個別に塗れば、ほかの窓を維持できる。 |
| 庭 | `garden/bench/seat`、`garden/bench/letter` | ベンチを動かすと手紙と封蝋も一緒に動く。 |
| 桟橋 | `port/deck[16]/plank` | 26枚のうち17枚目の板を目印にする。 |
| 二隻のヨット | `port/starboard/stripe`、`port/portside/stripe` | 同じ船の定義に由来する二隻。帆の帯は各船の `stripe` と `stripeEnd` の二つの三角形でできている。 |

### Node.js で色を変えてから描画データを作る

Node.js 22 でリポジトリ直下から実行できる。出力は変更の及んだ形、建物の三角形数、羽根の回転中心。

```sh
node --input-type=module <<'JS'
import { recipe } from './lib/recipe.mjs'
import { generateIsland } from './lib/island.mjs'
import { buildings, drawBuildings } from './lib/buildings.mjs'
import { tintLittle, previewLittle } from './lib/little.mjs'
import { Mesh } from './lib/geometry.mjs'

const r = recipe({ seed: 4217, form: 'bay', relief: 1, landmark: 'mill',
  season: 'summer', roof: 'clay' })
const source = buildings(generateIsland(r), r)
const proposal = tintLittle(source, 'village/west/door', '#ed654c')
const next = previewLittle(source, proposal)
const fixed = new Mesh(), rotor = new Mesh()
const info = drawBuildings(fixed, rotor, next.source)
console.log(next.changed, info.triangles, info.pivot)
JS
```

ここで作った `source` は Little L スタジオでも開ける。地形、植生、島の空や水のシェーダー、しおりはそれぞれ別の層にある。他の描画器では建物の足元に島が現れないため、建物が宙に浮いて見えることがある。島の再開には Worldseed の保存データを使う。

## 敷地を選ぶ規則

村の広場に向け、西・東・北の三方向を基準にする。各方向から左右54度まで18度刻み、中心からの距離を 4.8、5.15、5.55 m の三通りで試す。一軒21候補、三軒で9,261通り。各候補で幅4 m、奥行き3.4 m の範囲を15点サンプルし、次の合計が最小の組を選ぶ。

- 道の中心までの距離が 1.1 m を下回るときの不足分と、低すぎる土地や高低差への罰点。
- 方角と半径の基準値からのずれ。道に余裕があれば整った配置を選びやすい。
- 二軒の中心が 5.6 m より近いときの不足分。各組について評価する。

道が近くを通れば、家を少し回り込ませたり広場から離したりする。西の家は基準方向から動いても `village/west` のまま。屋根と花を季節に合わせて変えても敷地は変わらない。この方法は候補を比較する近似で、すべての島で道を空ける保証はない。

### 128島での確認

```sh
node examples/buildings-check.mjs
node --test tests/buildings.test.mjs tests/little.test.mjs
```

[検算スクリプト](examples/buildings-check.mjs) は島の4地形について32通りの種を使い、起伏は 0.5、1、1.6 と順に切り替える。港から各目的地に延びる三経路の全区間をそれぞれ10等分し、その各点と三軒の回転した外壁矩形との水平距離を調べた。**128島中、0.9 m 未満になった島は0件**。標本の最短は約 1.210 m で、種 86746、入り江、起伏 1 の島だった。道の中心線上での測定で、軒や植木鉢の張り出し、経路の外での通り抜けや、手作業で動かしたあとの建物は評価に含めていない。

## 記述と表示の大きさ

種 4217、入り江、起伏 1、赤瓦。Node.js 22 で上のスクリプトを実行したときの建築層の値。桟橋と船、ベンチと花鉢を含む。空の追加物、島の地面と樹木は別に生成される。

| 建物 | 季節 | .ll の UTF-8 | 展開した形 | 三角形 | 描画用頂点の有効範囲 |
| --- | --- | ---: | ---: | ---: | ---: |
| 風車 | 夏 | 17,849 B | 940 | 17,963 | 1,077,780 B |
| 風車 | 冬 | 18,377 B | 950 | 18,167 | 1,090,020 B |
| 灯台 | 夏 | 16,620 B | 916 | 18,835 | 1,130,100 B |
| 灯台 | 冬 | 17,102 B | 925 | 18,943 | 1,136,580 B |
| 天文台 | 夏 | 16,045 B | 889 | 18,782 | 1,126,920 B |
| 天文台 | 冬 | 16,523 B | 898 | 18,890 | 1,133,400 B |

風車では672三角形が回転する羽根とハブに属する。頂点は座標・法線・色・材質を一頂点20 B で持ち、各三角形に3個を使う。表の容量は使用中の頂点列だけを数えた。余分に確保した配列、CPU と GPU にそれぞれあるコピー、検査中のデータ、描画バッファなどを足すと実消費はさらに大きい。

## 描画器をつなぐとき

`buildings(island, recipe)` は文字列を返す。`island` には `sites`、`height(x,z)`、`road(x,z)` が必要。世界座標は m 単位、+Y が上、港は +Z 側。Little L の角度は度を使う。

`drawBuildings(mesh, rotorMesh, source)` は Little L の5基本形を三角形へ変換する。二つの行き先に `tri(a, b, c, color, kind)` を用意する。座標は XYZ 配列、色は 0xRRGGBB の整数、種類は 0 が通常、1 が旗の揺れ、2 が発光。返り値には次が入る。

- `pivot` は風車の回転中心、`spin` は毎秒の角度。風車のない世界ではそれぞれ `null` と 0。羽根用メッシュには時刻0の世界座標が入る。シェーダーで `pivot` を中心に世界の Z 軸で回す。
- `homes` は `village/*/wall` の中心と床高、幅、奥行き、方位 `yaw`（ラジアン）。`pier` は `port/deck[i]/plank` の板をまとめた床の水平範囲と天面高。全板がなくなると `null`。歩行は直立した家と水平の連続した桟橋を想定する。板を飛び飛びに消したときの穴、回転させた床や自由制作した家具との衝突は表現できない。
- `rooms` は壁、土台、枠、扉が標準の配置で残る建物の情報。玄関付近で床と室内を生成し、主要な家具には個別の当たり判定を設ける。
- `triangles` は合計の見積もり、`rotorTriangles` はそのうち羽根側の分。極小の三角形はメッシュ側で除外される場合がある。
- `warnings` は固定表示になる指定などを知らせる。島では `near` の距離にかかわらず描画し、明示的な `hide` は反映する。任意の `bob`、`sway`、羽根以外の `spin` は時刻0で固定する。Little L の Classic で動きを確認できる。

元の [Little L 1 の上限](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/language.md) に加え、描画前に建築層と空の追加物を合わせて60,000三角形以内、各形の保守的な境界を XYZ 各軸 ±2,000 m 以内に制限する。入力が超過した場合はメッシュに書き込む前に拒否する。これらの上限は負荷を抑えるためのもの。見た目や作業場所の安全性、他の物との重なりは別途確認する。
