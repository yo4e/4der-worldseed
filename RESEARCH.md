# Worldseed｜4der向け実験プロトタイプ　地形に合わせて暮らせる場所をつくる

2026年12月26日　設計前調査　｜　[第1部　再生成と記憶、3プロジェクトの調査と既存手法](ANCHORS.md)

## 生成する単位を、物から場所へ

第1部の問いは、白樺の一枝に掛けた札を再訪時に回復できるかだった。ここで実験の単位を広げる。**「海を望む丘に風車を建て、港から歩いて行きたい」とだけ伝えたら、地形、風車、道とその周囲の木を一緒に作れるか。明日、同じ場所を雪景色にしたら、昨日の仕事は続けられるか。** 札は、作り直した場所で仕事を続けられるか確かめる道具になる。

[4der の設計案](https://github.com/yo4e/4der/blob/bb296ac6c671a9a39a75bfa0baee627efdd6ab67/docs/PROTOTYPE.md) は小さな舞台と交換できる景色、AI なしでも存在する世界を提案する。[Petite Tomatoes の方針](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/RESEARCH_DIRECTION_2026-12-25.md) は形の手掛かりを残して必要な粒度を展開する。[Little L](https://github.com/yo4e/LittleL/tree/9279e7e2cabe00806e8cdaf075d62be67d8f19b0) は外部から短い記述で個体を編集する。その三つの間に、**何をどんな場所に置き、何とつなぐか**を地形に応じて解く役割を置く。

## 候補を絞るために読んだもの

| 先例 | 借りる発想 | 今回見送るものと理由 |
| --- | --- | --- |
| [Amit Patel, Making maps with noise functions](https://www.redblobgames.com/maps/terrain-from-noise/) | 周波数の違うノイズを重ね、島の形や標高分布を制御する。 | ノイズだけでは安全な作業場所や道は保証できない。目的地と経路には別の処理を用意する。 |
| [Emilien ほか, Procedural Generation of Villages on Arbitrary Terrains, 2012](https://perso.liris.cnrs.fr/egalin/Articles/2012-villages.pdf) | 候補地点の適性と拠点を結ぶ道を扱い、地形に応じた集落を作る。場所を決めるうえで最も近い先例。 | 歴史的な村落の再現や全区画の生成は行わない。拠点数を限定し地形変更後にも解き直せることを重視する。 |
| [Beneš ほか, Procedural Modelling of Urban Road Networks](https://cgg.mff.cuni.cz/~benes/PMoURN/) | 周辺の土地や水域、離れた拠点との関係から都市の道路を考える。 | 散策路の選定に都市の交通量シミュレーションは重い。勾配と水辺、既存経路を使って比較する。 |
| [Houdini HeightFields](https://www.sidefx.com/docs/houdini/model/heightfields) と [Masking](https://www.sidefx.com/docs/houdini/heightfields/masking.html) | 高さ・傾斜などで領域を絞り、地形に小物を散布する。 | 汎用ノードエディタは作らない。道をふさがない林や草地といった意味のある操作だけを開く。 |
| [Unreal Engine, Runtime Hierarchical Generation](https://dev.epicgames.com/documentation/unreal-engine/runtime-hierarchical-generation) | カメラ等を基準に必要範囲を選び、粗い配置と近くの細部の粒度を分けられる。 | 広大な世界のストリーミングを先送りし、小さな島で再現・移動・編集を計測する。 |
| [Lipp ほか, Local Editing of Procedural Models, 2019](https://peterwonka.net/Publications/pdfs/2019.EG.Lipp.LocalEditingProceduralModels.pdf) | 生成規則への変更と、ある個体に加えたローカルな編集を分離する。 | 類似形状への自動対応が誤ると作業記録を取り違える。生成側で安定した名前を決め、保留の仕組みを使う。詳細は[第1部](ANCHORS.md)。 |

## この試作で比較すること

1. **生成と体験**　同じ設定で種を替えた時と、同じ種で地形の規則を替えた時に、海岸線、場所の選択、道がどう変わるかを比べる。俯瞰で良く見えるだけでは足りない。実際に一人称の高さまで降りる。
2. **指示と結果**　人向けには選択肢と短い日本語の指示、外部のプログラムには機械可読な入力を用意する。解釈できた範囲を見せる。決められた語句の解釈を生成 AI による推論とは扱わない。
3. **変えるものと残すもの**　季節と時刻、地形、設置物、書き込んだ内容を分ける。種の変更で景色が一変しても、同じ個体として残すものと、場所を失い保留するものを区別する。保存するのは組み立てに必要な情報と編集結果。
4. **軽さの測定**　判定対象は、入力のバイト数、配布コード、生成時間、実際の頂点量、表示の負荷に分ける。上流の視覚500 KBという目標に、入力の大きさだけで達成印を付けない。

地形生成、適性評価、経路探索、個体への印はそれぞれ先例がある。ここで検証したいのは、地形に依存する指示を短い記述で渡し、生成中の判断を見たりやり直したりしながら、その場所での続きも引き継げる組み合わせだ。

## 実験して分かったこと

- 直線で結ぶと海に出るケースは1,200島の3,600本中366本。標高と経路を一緒に決め直した道では、[検査した測定点](ISLAND.md)に水没はなかった。
- 港の位置を動かしても仕事は続けられた。一方で、形や名前を使い回すと[別の個体に接続する失敗](COMPARISON.md)は残る。
- [入力の容量と実際の展開量](VERIFICATION.md)には大きな差がある。細部をどこまで展開するかは今後も優先して計測したい。

最初の版を動かした後、地形そのものに人の意思を反映する[ひと筆の実験](SKETCH.md)に進んだ。線を先に決め、同じ線の上で暮らし方を比較する。これなら地形の個性と暮らす条件を別々に操作できる。
