# 世界を作り直したあと、どの枝に札を戻すか

[Worldseed](README.md) のしおり機能 Branchmark　｜　2026年12月26日　｜　実装前の調査と選定

**三本の白樺がある。真ん中の一本に「明日、この先を描く」と札を結ぶ。隣の木だけ作り替え、湖の向こうまで離れて戻る。札を元の枝に戻せるか。では、札を結んだ木そのものが別の木に変わっていたらどうするか。**

前半だけなら座標を保存しても成功して見える。後半で故障を発見できるようにしたい。今回の目標は、対象の生成条件と部位を照合し、戻せるときだけ自動で結び、判断が必要な札を本文ごと人に返すこと。ここまでの検討から、[地形と暮らす場所を一緒に生成する第2部](RESEARCH.md)へ進んだ。しおりを失ったときの[比較結果はこちら](COMPARISON.md)。

## 1　12月22〜26日の公開資料をたどる

### 4der が残したいもの

[Org の入口](https://github.com/4der-project/.github/blob/2a6c983dae49a748ff493eead211732bc9e4da0b/profile/README.md)から、本体の [yo4e/4der](https://github.com/yo4e/4der/tree/bb296ac6c671a9a39a75bfa0baee627efdd6ab67) に進んだ。確認した公開 Org はプロフィール用の一件。本体は構想段階で実行コードはまだない。独立した CONCEPT.md に当たる議論は次の資料に分かれている。

* [VISION](https://github.com/yo4e/4der/blob/bb296ac6c671a9a39a75bfa0baee627efdd6ab67/docs/VISION.md) で大事なのは、空間を作り替えても昨日始めた仕事を続けられること。オフィスから浜辺へ持っていく青いバインダーが好例だ。
* [ARCHITECTURE](https://github.com/yo4e/4der/blob/bb296ac6c671a9a39a75bfa0baee627efdd6ab67/docs/ARCHITECTURE.md) は今の場所を World、続くものを Anchor、他所への入口を Gate、任意参加の知能を Partner とする。景色を変える権限と、記録を読む・書く権限も区別する。
* [PROTOTYPE](https://github.com/yo4e/4der/blob/bb296ac6c671a9a39a75bfa0baee627efdd6ab67/docs/PROTOTYPE.md#L139-L179) は小さな舞台、交換できる周囲と道具、描画器の外の JSON、閉じて開いたあとに何かを回復する試験を提案する。AI が不在でも成立し、最初は模擬入力でよい。

そこで、世界を変える人が札の本文を読む必要のない、持ち出し可能な Anchor を切り出す。4der の公式仕様を決めるものではない。

### Petite Tomatoes が見せた「同じ形」の難しさ

調査版 [2f920a0](https://github.com/yo4e/PetiteTomatoes/tree/2f920a070b2eaa2bebbd5113287ca07e61a9579d)。[CONCEPT](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/CONCEPT.md) では岩や木を必要なときだけ展開し、札や傷を残す問いがすでにある。[12月25日の方針](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/RESEARCH_DIRECTION_2026-12-25.md) は、軽さの制約下で自然な造形を追い、材質・距離・対象に応じて手法を選ぶ。球だけで全部を作る必要はない。

| 公開実験 | 読み取れる事実 | 札への含意 |
| --- | --- | --- |
| [01 岩](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_01.md)・[02 白樺](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_02.md) | 岩は種から再構成できる。林は476本。基準木一本でも近景の頂点と索引は約11.5 MB。[枝の生成器](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/birch.js#L1-L43) は幹と主枝の骨格を細密化に先立って求められる。 | 詳細メッシュや画素の番号を保存する必要がない。枝を通る折れ線上の長さの比を残す。 |
| [03](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_03.md)・[03A](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_03A.md#L39-L51) | 四つの実を見分ける実験から、写真を参照した六球の比較へ。球は皮を決める影響範囲。メッシュから直接描画にして本描画23,850→7,474三角形でも実験の視覚合計差は1,536 B。 | 見えている皮と入力の球を混同しない。転送量、保存量、形状の保持量、処理時間を分ける。 |
| [03B](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_03B.md#L26-L41) | 実は10球。別の11球の輪で、球を固定し丸め幅を0.34から0.80へ変えると穴が閉じる。 | 部品の列が同じでも特徴は消える。生成条件の変更を要確認にする。穴の自動追跡は扱わない。 |
| [04 谷](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/EXPERIMENT_04.md) | 赤い木は距離で190、1,424、11,299球。段階別の再生成を照合。編集の保存は課題。入口の球137,242 Bに対し補間面5,686,118 B。 | その時見える球への参照は脆い。段階が変わっても共通の部位を先に選ぶ。 |

[実験04の新しい先行研究調査](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/RESEARCH_04_VALLEY.md) は球の場、直接描画、格子の圧縮、段階の境目を比較済み。今回その比較は繰り返さない。今回の判断に効くのは、同じ物が別の表現に化けることと、形状だけの数値から全メモリを推定できないことだ。

[監査 #1](https://github.com/yo4e/PetiteTomatoes/issues/1) と [PTSG 0.2 の固定 ID と局所編集](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/PTSG.md#L74-L87) は固定 ID、版、局所位置、枝の削除時の明示的な扱いをすでに提案している。種だけでは個体も形も特定できない。例えば白樺の個体モードでは高さも形に効く。[谷の生成コード](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/valley/world.js) ではグループの追加順が ID に入る。現行の実験には十分でも、保存した印を後日参照する契約は別途必要だ。

### Little L が速くできることと、送信者に残る責任

調査版 [9279e7e](https://github.com/yo4e/LittleL/tree/9279e7e2cabe00806e8cdaf075d62be67d8f19b0)。[研究課題](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/context.md) は AI が短い記述で世界を動作中に編集し、他の作り手へ渡せること。Classic / Real、絵画的な白樺の研究、歩行表示がある。[外部編集](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/live.md) は版付き JSON。AI 呼び出しは外側が担う。[実装](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/src/language.mjs) は記述を展開し、変更全体を検証する。[言語仕様](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/docs/language.md#L79-L98) も、同じ添字を別の意味で再使用した場合に限界があると明記する。

実際の [港](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/worlds/harbor.ll) と [精密版](https://github.com/yo4e/LittleL/blob/9279e7e2cabe00806e8cdaf075d62be67d8f19b0/worlds/harbor-detailed.ll) を Node.js で展開して調査した。桟橋右側の三本目の杭の先を水色にする。共通の壁材、杭のキャップ定義、一個の edit のいずれも文法は通る。変色する形は通常版でそれぞれ **27、10、1**。精密版では **22、10、1**。親の配列番号も版で動く。変更の対象を守るには、個体まで展開して前後を比べ、形の変化と色の変更を区別する必要がある。

## 2　既存の解法をどこまで借りるか

| 一次資料・ツール | 解いていること | 今回の判断 |
| --- | --- | --- |
| [Kripac, 1997, A mechanism for persistently naming topological entities](https://doi.org/10.1016/S0010-4485%2896%2900040-1)（抄録） | CAD 操作履歴を再評価した前後で面や稜線の名前の対応を作る。 | 生成前後の対応という問題設定を採用。任意の幾何の分割・併合は推定しない。 |
| [Lipp ほか, 2019, Local Editing of Procedural Models §4](https://peterwonka.net/Publications/pdfs/2019.EG.Lipp.LocalEditingProceduralModels.pdf#page=4) | 導出木の経路の弱さを指摘し、局所構造や属性別の文脈から対象を表す meta-locator と編集の転送を提案。 | 最も近い。今回は生成側の明示的な名前と入力を使える。似ている位置への推定転送は、取り違えが作業記録に残るので人が決める。 |
| [Scopigno ほか, Effective annotations over 3D models](https://iris.cnr.it/handle/20.500.14243/390515)（抄録） | ClippingVolumes による領域注釈と複数解像度への対応。 | 点の札に限定し、形状や領域マスクを保存しない。表面を塗った範囲を復元するなら再検討する。 |
| [W3C Web Annotation Data Model §4](https://www.w3.org/TR/annotation-model/#specific-resources) | 本文と対象を分け、Selector と State でどの部分・どの状態かを記述。 | この分離を使う。JSON-LD 互換は主張しない。 |
| [OpenUSD UsdGeomPointInstancer](https://openusd.org/release/api/class_usd_geom_point_instancer.html#details) | インスタンス配列とは別に ids を持たせ、ID でマスクできる。 | 生成順から独立した ID を持つ。USD の完全なシーン合成機能は単体の札には不要。 |
| [モデルビューアの Hotspots](https://modelviewer.dev/examples/annotations/) | モデル座標やアニメーション表面に注釈を載せ、画面に投影できる。 | 注釈の可読性のため投影する。部位の存在判定は表示の外で行う。 |
| [ARCore の Anchor](https://developers.google.com/ar/develop/anchors) | 現実空間の追跡に合わせて物体の姿勢を更新する。 | 相対位置の考えを使う。仮想の木が別個体に替わる問題は空間追跡だけでは判断できない。 |
| [RFC 6902 §§4.6–5](https://www.rfc-editor.org/rfc/rfc6902.html#section-4.6) | 順序付き変更と test による前提条件、失敗時の扱い。 | 古い版の拒否と一括検証を使う。Little L の ops や今回の命令は RFC 6902 互換ではない。 |

## 3　何を作るか

候補には、近景向け生成器の索引、谷の描画高速化、世界をまたぐ札があった。索引の有用性を確かめるには作例と未知題材の評価群が要る。谷は比較が進んでいる。札には [三本の木の具体試験](https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/NORTH_STAR.md#L23-L31) があり、4der の継続性と Little L の個体編集を一緒に確かめられる。そこで札を選ぶ。

* **自動で戻してよい条件**　対象が一意で、生成規則の版と形を決める入力が保存時と一致する。移動や表示色の変更に追従する。枝は根元からの距離の比で指定する。
* **戻してはいけない条件**　対象がない、重複する、版や形が違う。保存した札は保留し、人が指定した場所へ移すか、元の個体を復旧する。拒否しすぎる損失も測る。
* **検算**　座標だけ、配列順だけ、IDだけで戻した結果を対照にする。三本のうち変えた一本、札を掛けた一本、触らない一本を別々に照合する。隣の変更、往復、削除、同名での作り直し、版衝突、保存・読込を含める。
* **限界**　意味が変わったのに生成側がすべて同じ情報を申告した場合は識別できない。類似度や生成の写実性、複数人の心理的な同一感は別の実験を要する。

新しい点は、安定 ID の発明にはない。公開済みの二つの処理系に、誤って引き継いだことを発見できる小さな共通の試験と、人が札を救い出す手段を持たせる点にある。
