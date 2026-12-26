# 森を濃くしても、あの一本はそのままに

[Worldseed｜4der向け実験プロトタイプ](README.md)　·　[植生の生成器](lib/vegetation.mjs)　·　[白樺の骨格](BIRCH.md)　·　[検証](tests/vegetation.test.mjs)

種 4217 の入り江で、森の密度を 35% から 63% に上げると、一般の木が 59 本から 118 本に増える。先にあった59本の位置、種類、幹の高さ、枝葉を決める種はそのまま残る。庭の三本には別々の名前と種があり、森を 0% にしても残る。

## どこに植えるか

* 島を 39 × 39 に区切り、各マスの候補を少しずつずらす。標高 0.64 m 未満の場所と、1 m の間隔で調べた高さの勾配が 0.86 を超える場所を除く。うねりのある分布を重ね、林の濃い場所と空き地をつくる。
* 港・丘・村・庭の中心からそれぞれ 5・6・10・7 m、道の中心線から左右 2 m、地形生成器が選んだ丘から海への線分から左右 0.55 m を空ける。一般木では幹の傾きや枝の張り出しを含む幅、岩と低木では塊の大きさを見込んで候補を絞る。これは水平面上の余白で、建物・庭木を含む視界全体の保証はしない。
* 場所ごとの乱数で候補に優先順を付け、最大204本を選ぶ。各候補には別の 0〜1 の値を割り当て、密度より小さければ植える。63% は一本ごとに使う閾値で、林の面積率や本数の比率を指定する値ではない。
* 種と地形を固定しても、森の密度と地形の起伏を一緒に変えれば適地が変わり得る。一般木の ID は同じ生成条件内での照合に使う。世界の変更をまたぐしおりは、別途固定 ID と生成条件を持つ庭木に付ける。

## 何を描くか

一般木は、張り出した広葉樹、段を重ねたモミ、細長い糸杉の三系統。春は広葉樹の一部を花色に、夏は緑、秋は黄や朱、冬は枝の輪郭と雪をかぶった常緑樹が目立つ色にする。低木、岩、草、野花は別の 85 × 85 の候補から選ぶ。草丈や花の位置は一株ずつ異なり、花の色には近くの株と共通の分布を使う。

庭木は [Petite Tomatoes の白樺](BIRCH.md)から取った低い主枝と29本の枝を両方の解像度で使う。近づくと幹の皮目、主枝の断面、小枝と葉、周囲の花弁を細かくする。開花を指定した木は冬にも雪をかぶった赤い花をつける。これは空想の演出である。しおりは静止した枝の骨格上に置く。葉や草の揺れは[描画側](ui/render.mjs)が素材番号 1 の頂点に加える。

## 手元で試す

`vegetation(mesh, island, recipe, trees, detail)` は `mesh.tri(a,b,c,color,kind)` に三角形を追加し、一般木・庭木・岩・低木・草の群れ・野花の数を返す。岩が二つ組の場合は一群と数える。詳細版は全景版と入れ替える。一般木の配置だけが必要なら `woodland(island, recipe)` を使う。

```sh
node --test tests/vegetation.test.mjs
node --input-type=module <<'JS'
import { recipe } from './lib/recipe.mjs'
import { garden } from './lib/world.mjs'
import { generateIsland } from './lib/island.mjs'
import { Mesh } from './lib/geometry.mjs'
import { vegetation, woodland } from './lib/vegetation.mjs'

const r = recipe({seed:4217, form:'bay', relief:1, density:0.63, grove:'birch'})
const island = generateIsland(r), trees = garden(island,r.grove)
for (const density of [0,0.35,0.63,1]) {
  console.log(density, woodland(island,{...r,density}).length)
}
for (const season of ['spring','summer','autumn','winter']) {
  for (const detail of [false,true]) {
    const mesh = new Mesh(detail ? 95000 : 60000)
    const counts = vegetation(mesh, island, {...r,season}, trees, detail)
    console.log(season, detail, counts, mesh.size, mesh.bytes.byteLength)
  }
}
JS
```

### 生成したメッシュの量

上の条件で Node.js 22.23.4 から測った植生レイヤーのみの値。三角形1枚につき 3 頂点 × 20 B で計算できる。

| 季節 | 全景の三角形 | 全景の有効長 | 詳細の三角形 | 詳細の有効長 |
| --- | ---: | ---: | ---: | ---: |
| 春 | 44,656 | 2,679,360 B | 73,945 | 4,436,700 B |
| 夏 | 44,504 | 2,670,240 B | 73,793 | 4,427,580 B |
| 秋 | 44,504 | 2,670,240 B | 73,793 | 4,427,580 B |
| 冬 | 37,788 | 2,267,280 B | 56,808 | 3,408,480 B |

配列の未使用分、CPU と GPU の同時保持、他の描画レイヤー、影や一時領域を含まない。植生の有効長だけで Petite Tomatoes の視覚 500,000 B の目標を超える。現在は周囲の木を含むレイヤーをまとめて再生成している。

試験では、密度の変更、四種の地形での一般木の幹と岩の頂点、解像度の往復、冬の一本だけの開花を確認した。庭木三本の90枝について、実際に三角形に渡す断面の中心を集計し、717個の制御点との位置差が両解像度で各軸 10⁻¹¹ m 未満だった。これは単精度に変換する前の確認であり、画面に投影したときのずれや知覚上の同一性は別に評価が要る。
