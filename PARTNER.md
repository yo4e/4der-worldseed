# 手元のブラウザに、別のプログラムから島をつくる

[Worldseed｜4der向け実験プロトタイプ](README.md)　·　[サーバー](partner.mjs)　·　[コマンドライン](partner-client.mjs)　·　[世界の編集処理](lib/world.mjs)

ローカル連携を使うと、同じコンピューター上のプログラムから「島を春の岬に替えて、丘に灯台を置く」といった変更を実行できる。画面側が新しい版を取得して島を描き直す。外部 AI が使える命令も人が実行する JSON と同じ。AI サービスへの登録や接続は必要ない。

GitHub Pages では「コード」タブで変更を貼り付け、内容を確認してから反映する。以下は、自動で反映したいときに手元で起動する追加機能。

## 一つの島をブラウザと端末で開く

Node.js 22.23.4 で確認した。追加パッケージは不要。リポジトリのルートで端末を二つ開く。

**端末 A** でサーバーを起動する。

```sh
node partner.mjs
```

起動時に表示された URL を、このコンピューターのブラウザで開く。画面が開くとアドレス欄から接続情報が消える。再読込したあと連携に戻るには、端末 A の URL 全体で開き直す。URL を知るプロセスは、この島の設定を変更できる。URL はチャットやリポジトリ、画面共有に出さない。終了までは端末 A を開いたままにする。

**端末 B** で、次の一行だけを実行する。macOS の zsh または Bash 用。

```sh
read -r -s worldseed_url
```

端末 A の URL を末尾まで貼り付け、Return を押す。入力中の文字は表示されない。次に、状態を取得する。

```sh
WORLDSEED_URL="$worldseed_url" node partner-client.mjs state
```

取得できる項目は `format`、`revision`、`recipe`、`ops`、`crafts`。新しいサーバーは版 0 の初期の島から始まる。画面で変更した場合は、表示された最新の版を次の `base` に使う。

## 岬に灯台を建てる

端末 B で実行する。以下は版 0 から始める例。

```sh
WORLDSEED_URL="$worldseed_url" node partner-client.mjs apply <<'JSON'
{
  "base": 0,
  "set": {"form": "cape", "season": "spring", "landmark": "beacon", "hour": 17.5}
}
JSON
```

成功すると返ってくる版は 1。続けて、村の西の家の扉だけを朱色にする。[Little L の例](BUILDINGS.md)と同じ操作を使う。

```sh
WORLDSEED_URL="$worldseed_url" node partner-client.mjs apply <<'JSON'
{
  "base": 1,
  "ops": [{"op": "add", "path": "", "code": "edit village/west/door tint #ed654c"}]
}
JSON
```

## 庭に作品を追加する

次の版 2 で、庭の工房に橙色の球を置く。扉を塗り替えた指示もそのまま残る。

```sh
WORLDSEED_URL="$worldseed_url" node partner-client.mjs apply <<'JSON'
{
  "base": 2,
  "crafts": {"garden": "orb sunfruit #e66a22 .5 .5 .5"}
}
JSON
```

`crafts` には `port`、`village`、`hill`、`garden` のうち変更する場所だけを書く。一か所ごとに [Little L](lib/craft.mjs) の文字列全体を差し替え、値を `null` にするとその場所の作品を外す。版 3 なら `{"base":3,"crafts":{"garden":null}}` で庭の作品だけ、`{"base":3,"clearOps":true}` で扉の塗り替えだけを外せる。両方を同時に外す場合は次の一件で済む。

```sh
WORLDSEED_URL="$worldseed_url" node partner-client.mjs apply <<'JSON'
{"base":3,"crafts":{"garden":null},"clearOps":true}
JSON
```

もし別の人やプログラムが先に変更したら、版の衝突を受け取る。もう一度 `state` を読み、先の変更を残せるか確かめて指示を作り直す。

作業を終えるときは、残したい島をブラウザの「保存と共有」から JSON で保存する。端末 B で `unset worldseed_url` を実行し、端末 A で Ctrl+C を押す。サーバーを終了すると、そのセッションの接続情報と島の状態は無効になる。

## 自分のプログラムにつなぐ

自分のプログラムからは、上の CLI を子プロセスとして呼び出せる。接続用 URL を環境変数 `WORLDSEED_URL` に渡し、変更は標準入力に UTF-8 の JSON で書き込む。結果の JSON は標準出力、エラーは標準エラー出力に出る。終了コードは成功が 0、版の衝突が 2、その他の失敗が 1。信頼するローカルの実行プロセスにだけ URL を渡す。外部 AI に判断を依頼するときは、共有してよい状態だけを渡し、返ってきた編集を手元のプログラムが送信する。

HTTP を直接扱う場合は、接続用 URL の `#partner=` に続く値を手元で取り出し、両方の要求で `Authorization` ヘッダーに `Bearer`、半角空白、その値を順に指定する。送信先は起動時に割り当てられた `http://127.0.0.1` のポートだけ。クエリ文字列は受け付けない。

| 操作 | 送るもの | 成功時 |
| --- | --- | --- |
| `GET /state` | 本文なし | 現在の島を `observe(book)` で返す |
| `POST /apply` | `Content-Type: application/json`。本文は `propose` が受け取る `base` と `set`、`ops`、`clearOps`、`crafts` の組み合わせ | 実際に `materialize` が通ったら更新し、新しい島を `observe(book)` で返す |

設定可能な項目と値は [recipe.mjs](lib/recipe.mjs) にある。送信できる本文は 128 KiB まで。累積した建物の編集は32件・64 KiBまで。工房は一か所につき UTF-8 で 8,000 B まで。変更の検証や生成に失敗した場合は、設定、建物、工房の作品を元のままに保つ。

| HTTP | 確認すること |
| --- | --- |
| 400 | JSON、版番号の形式、設定値、Little L の対象と構文 |
| 401 / 403 | 起動し直したあとの URL、接続元と送信先 |
| 409 | 最新の版と変更内容。古い要求は適用されていない |
| 413 / 415 | 本文のサイズと Content-Type |

## 境界と限界

* [Node.js の待ち受け設定](https://nodejs.org/docs/latest-v22.x/api/net.html#serverlistenport-host-backlog-callback)で `127.0.0.1` と空きポートを指定する。接続用の値は起動ごとに作り直す。ブラウザと API は同じオリジンから利用する。ホストが違う要求や、別のオリジンを指定した要求は受け付けない。
* URL の[フラグメント](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)はページの取得時にサーバーへ送られない。認証情報はその後の API リクエストでヘッダーに入る。端末のスクロール履歴、クリップボード、ブラウザの履歴や開発者ツールに残る場合がある。
* サーバーはしおりを受け付けず、本文を状態に含めない。設定、建物の指示、工房の作品は、この接続を持つほかのプログラムにも見える。秘密を建物の名前やコードに含めない。ファイルへの変更履歴やアクセスログは作らない。
* 静的配信は起動時の `index.html` と `ui/`、`lib/`、`vendor/`、`assets/` 配下の対象ファイルに限る。ソースを変更したらサーバーを再起動する。公開サーバーや複数人向けの認証機能は想定していない。
* 画面は変更後の状態を取得する。短い間隔で何度も変更すると、中間の景色が表示されない場合がある。同じ版からの複数の変更を自動でマージする機能はない。

## 動作確認

`node --test tests/partner.test.mjs` は一時的なローカル待ち受けを使う。静的配信の範囲、認証、異なるオリジンの拒否、生成失敗後の状態、同じ版からの同時変更、CLI の入出力、別セッションとの分離、工房の部分更新と削除を確認する。受信ポートが禁止された実行環境では、この試験にはループバック接続の許可が必要になる。

## 手描きの島を外部からつくる

[三日月をつくる変更案](SKETCH.md) を上の手順で送れる。状態から取得した現在の版を使い、形と座標列をひとまとめにして渡す。取得する設定の中には手描きの線も含まれる。
