# 2つの使い方と、公開の手順

skin-match は、同じ画面を2通りの構成で動かせます。

| | サーバーなし版 | フル構成（ログイン版） |
| --- | --- | --- |
| 開き方 | https://cedarcraftworks.github.io/skin-match/ | 手元：`docker compose up --build` → http://localhost:3000<br>ネット：Render に公開した URL |
| 記録の保存先 | その端末のブラウザ（localStorage） | PostgreSQL（ログインした本人だけが読める） |
| 判定 | ブラウザの中の TypeScript | Python の判定サービス |
| ログイン | なし | メールアドレスとパスワード |
| 向いている使い方 | 1台の端末で手軽に使う。記録を外に出したくない | スマホとパソコンなど、どの端末からでも同じ記録を使う |
| 公開の仕組み | main に入ると GitHub Actions が GitHub Pages に公開 | CI が通った変更だけを Render が公開 |

サーバーなし版の記録は、バックアップの「書き出す」で JSON にできます（今のところ、フル構成への取り込み機能はありません）。

## フル構成を手元で動かす

必要なのは Docker だけです。

```bash
git clone https://github.com/cedarcraftworks/skin-match.git
cd skin-match
docker compose up --build
```

http://localhost:3000 を開き、「はじめての方は新規登録」から登録します。記録は Docker のデータベースに保存されます。

| URL | 中身 |
| --- | --- |
| http://localhost:3000 | 画面（nginx）。`/api/` は Java の API へ中継するので、ブラウザからは同じオリジンに見える |
| http://localhost:8080/swagger-ui.html | API の仕様書（OpenAPI から自動生成） |
| http://localhost:8000/docs | 判定サービス（Python）の仕様書 |

止めるときは `docker compose down`、記録も消すときは `docker compose down -v` です。

## フル構成をネットに公開する（Render）

`render.yaml` に、判定サービス・API・画面・PostgreSQL の4つをまとめて書いてあります。作る前に、Render の無料プランの最新の条件（休止や期限）を確認してください。無料プランでは、しばらく使わないとサービスが眠り、次に開いたときに起きるまで1分ほどかかります。

1. [Render](https://render.com) に GitHub のアカウントでログインし、**New → Blueprint** からこのリポジトリを選ぶ
2. 次の2つの値を入れて作成する
   - `skin-match-api` の `ANALYZER_URL`：判定サービスの公開 URL（例：`https://skin-match-analyzer.onrender.com`）
   - `skin-match-web` の `API_UPSTREAM`：API の公開 URL（例：`https://skin-match-api.onrender.com`）

   名前が使われていると URL の末尾に文字が付くので、作成後に各サービスの画面で実際の URL を確かめ、違っていたら直してください。
3. `skin-match-web` の URL を開き、新規登録して使う
4. （任意）GitHub のリポジトリの **Settings → Secrets and variables → Actions → Variables** に、`FULL_APP_URL` として画面の URL を入れる。次にサーバーなし版が公開されたとき、そこからログイン版への案内が出る

### 公開の流れ

- main に変更が入ると、まず GitHub Actions の CI が動く。Python・Java・TypeScript のテストに加えて、**フル構成を Docker で起動し、本物のブラウザで「新規登録 → 記録 → 判定 → ログアウトして入り直す」まで操作して確かめる**
- CI が通った変更だけを Render が公開する（`autoDeployTrigger: checksPass`）
- API は起動時に Flyway でデータベースの形を最新にする

### つまずきやすい点

| 症状 | 原因と対処 |
| --- | --- |
| 画面は開くが、登録で「通信に失敗しました」 | `API_UPSTREAM` が API の URL と違う。末尾に `/` を付けずに入れ直す |
| 判定で 502 や 503 が返る | `ANALYZER_URL` が違うか、判定サービスが眠っていて起動中。少し待ってからやり直す |
| 最初の表示がとても遅い | 無料プランのサービスが眠っていた。起きた後はふつうの速さに戻る |
