<p align="center">
  <a href="https://subtube.cycle1223.com">
    <img src="public/icons/logo-mark.svg" alt="SubTube ロゴ" width="120">
  </a>
</p>

<h1 align="center">SubTube</h1>

<p align="center">
  <b>選んだチャンネルだけが並ぶ YouTube 登録チャンネルフィード。</b><br>
  登録はそのまま、ノイズはなし、別アカウントも不要。<br>
  オープンソース(Apache 2.0)で、セルフホストできます。
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue" alt="License: Apache 2.0"></a>
  <a href="https://github.com/hseunghwan/subtube/stargazers"><img src="https://img.shields.io/github/stars/hseunghwan/subtube?style=flat" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://subtube.cycle1223.com"><b>ウェブサイト</b></a> ·
  <a href="docs/self-hosting.md"><b>ドキュメント</b></a> ·
  <a href="https://subtube.cycle1223.com"><b>ライブデモ</b></a> ·
  <a href="android/README.md"><b>Android アプリ</b></a> ·
  <a href="https://github.com/hseunghwan/subtube/issues"><b>Issues</b></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.ko.md">한국어</a> · <b>日本語</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <img src="docs/screenshots/feed-dark.png" alt="SubTube のフィード(ダークテーマ)" width="900">
</p>

## なぜ作ったのか

YouTube の登録チャンネルフィードには、これまでに登録したすべてのチャンネルが混ざって表示されます。
本当に学びたい数チャンネルだけを見たいときもありますが、ほかの登録を解除したり、そのためだけに Google アカウントを
新しく作ったりはしたくありません。

SubTube は Google アカウントでログインして登録チャンネルの一覧を読み込み、フィードに入れるチャンネルにチェックを付けられるようにします。
選んだチャンネルの最新動画が見慣れた YouTube 風のグリッドで並び、実際の登録チャンネルは一切変わりません。

画面は YouTube ウェブ版のレイアウト(余白、サイズ、色)を実測して再現しているので、いつもどおりの感覚で使えます。
画面の言語はデバイスの言語に合わせます（韓国語、英語、日本語、中国語（繁体字・簡体字）、ポルトガル語（ブラジル）、スペイン語（中南米）、インドネシア語、ドイツ語、フランス語、ベトナム語、タイ語）。それ以外の言語では英語で表示され、メニューの下部で言語を選ぶこともできます。文言は `src/messages/<言語>.json` にあります。

## 主な機能

- **登録チャンネルから選ぶ。** 登録一覧を読み込み(`subscriptions.list mine=true`、50 件ずつ)、検索、選択中のみ表示、
  すべて選択・解除ができます。登録していないチャンネルもチャンネル ID、URL、`@handle` で追加できます。
- **集中できるフィード。** 選んだチャンネルの最新動画を時系列で、サムネイル、タイトル、チャンネル、投稿日時、長さ、再生回数とともに表示します。
  無限スクロール、フィルタチップ、サイドバーからのチャンネル別表示、フィード内検索、ライブ表示。初期表示の動画タブには Shorts が混ざらず、Shorts は専用のタブで見られます。
- **YouTube のような再生画面。** `/watch?v=` ページで公式の埋め込みプレーヤーを使って再生し、説明、固定コメント、次の動画の一覧を表示します。
  フィードではミュートでプレビュー再生し、戻るとミニプレーヤーで再生を続けます。
  「YouTube で開く」ボタンと、常に新しいタブで再生するオプションもあります。
- **押したときだけ動く操作。** 高評価・低評価、自分の再生リストへの保存、後で見る(YouTube の「後で見る」は API から追加できないため
  非公開の再生リストを使用)、共有。
- **どこでも見やすい画面。** ダーク・ライト・デバイスのテーマ、ドロワー付きのモバイルレイアウト、最近の検索。
- **インストールできる PWA。** manifest、アイコン、アプリシェルとオフラインページをキャッシュする service worker。
- **Android アプリ。** サイトをラップし、アプリを離れてもピクチャー・イン・ピクチャー(PiP)で再生を続けます。
- **モックモード。** Google のキーがなければ架空のチャンネルと動画で動くので、1 分で画面を試せます。
- **マルチユーザーでプライバシー重視。** ユーザーごとのデータファイル、署名付きセッション Cookie、ログインを許可するアカウントの一覧、
  ユーザーごとのリクエスト制限、ワンクリックの「連携解除とデータ削除」。

| 再生画面 | チャンネル選択 | ライトテーマ、モバイル |
| --- | --- | --- |
| ![再生画面](docs/screenshots/watch-dark.png) | ![チャンネル選択](docs/screenshots/channels-dark.png) | ![モバイル、ライトテーマ](docs/screenshots/feed-mobile-light.png) |

youtube.com と並べて比べた画面は [docs/compare](docs/compare)、実測値は [docs/design-notes.md](docs/design-notes.md) にあります。

## クイックスタート(セルフホスティング)

**Node.js 20 以上**が必要です。

### 1. 起動する

```bash
git clone https://github.com/hseunghwan/subtube.git
cd subtube
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3417
```

Google のキーが空の場合はモックモードで起動します。**`http://localhost:3417`** で開いてください(`127.0.0.1` ではなく)。
OAuth のリダイレクト URI とページのホストが同じでないと、ログイン用 Cookie が一致しません。サーバーは `127.0.0.1` だけで待ち受けます。

### 2. Google Cloud の OAuth クライアントを作る

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成します。
2. **YouTube Data API v3** を有効にします(API とサービス → ライブラリ)。
3. **OAuth 同意画面**を設定します。ユーザーの種類は外部、スコープ `https://www.googleapis.com/auth/youtube.force-ssl` を追加し、
   自分の Google アカウントをテストユーザーに加えます。
4. 種類が**ウェブ アプリケーション**の **OAuth クライアント ID** を作成し、リダイレクト URI に
   `http://localhost:3417/api/auth/callback` を登録します。

### 3. 設定してログインする

```bash
# .env.local
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
SUBTUBE_ALLOWED_EMAILS=you@gmail.com   # 誰でも使えるようにするなら *
```

`npm run dev` を再起動し、**Google でログイン**してからチャンネルを選びます。
本番用ビルドは `npm run build && npm start` です。

すべての環境変数、リバースプロキシ配下での HTTPS 公開、macOS の launchd、テストモードのアプリで 7 日後に切れるトークン、
トラブルシューティングは **[docs/self-hosting.md](docs/self-hosting.md)**(英語)にまとめています。

## Android アプリ

[`android/`](android/README.md) はサイトを WebView でラップし、ウェブページだけではできないことを加えます。

- **ピクチャー・イン・ピクチャー**: 再生中にアプリを離れると、再生/一時停止ボタン付きの PiP ウィンドウで再生を続けます。
- **Custom Tab での Google ログイン**: Google は WebView 内の OAuth をブロックするため、ログインは Custom Tab で行い、
  ワンタイムコードと PKCE 方式の verifier でアプリに引き渡します。
- 横向きの全画面再生、戻るとミニプレーヤーに折りたたまれる動作、外部リンクはブラウザで開く。

`./gradlew assembleDebug` または `assembleRelease` でビルドします。準備、署名、ログインの流れは [android/README.md](android/README.md) にあります。

## 仕組み

```
ブラウザ / PWA / Android WebView
        │
        ▼
Next.js アプリ (App Router, 127.0.0.1:3417)
  ├─ ページ: フィード · /watch · /channels · /privacy · /terms
  └─ /api/*: auth, channels, feed, selection, settings, rating, playlists, watch-later, account …
        │
        ├─ YouTube Data API v3   登録チャンネル、チャンネル、動画、再生リスト、評価、コメント
        ├─ YouTube RSS フィード  チャンネルごとの最新アップロード(API 割り当ての節約)
        └─ data/users/<id>.json  トークン、選んだチャンネル、設定(ユーザーごとに 1 ファイル)
```

フィードはまずチャンネルごとの RSS を読み、さらにスクロールするとチャンネルのアップロード再生リストから続きを読みます。
動画タブは動画ごとに Shorts かどうかを確認せず、チャンネルの通常動画の再生リストを読みます。

### 技術スタック

| 分野 | 技術 |
| --- | --- |
| ウェブ | [Next.js](https://nextjs.org/) 16 (App Router)、React 19、TypeScript、素の CSS |
| データ | YouTube Data API v3、YouTube RSS([fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)) |
| 認証 | Google OAuth 2.0(`openid email youtube.force-ssl`)、HMAC 署名付きセッション Cookie |
| 保存 | ディスク上の JSON ファイル、ユーザーごとに 1 つ |
| PWA | Web App Manifest、service worker |
| Android | Kotlin、WebView、Custom Tabs、ピクチャー・イン・ピクチャー(minSdk 26) |
| ホスティング(公開インスタンス) | Oracle Cloud VM + systemd + Cloudflare Tunnel |

### ディレクトリ構成

```
src/app/          ページと API ルート
src/components/   UI(フィード、再生画面、ミニプレーヤー、チャンネル選択 …)
src/lib/          Google OAuth、YouTube API・RSS、セッション、ユーザーごとのストア
public/           アイコン、service worker
android/          Android WebView アプリ
deploy/           Linux VM と launchd のデプロイスクリプト
docs/             セルフホスティングガイド、デザインメモ、スクリーンショット
```

## プライバシー

SubTube は登録チャンネルの一覧、選んだチャンネル、設定を、ログインしたサーバーにユーザーごとに保存するだけです。
登録チャンネルを変更することはありません。高評価・低評価や再生リストへの保存は、ボタンを押したときだけ行います。
Google アカウントからいつでもアクセス権を取り消せ、「連携解除とデータ削除」で保存されたファイルはすぐに削除されます。
公開インスタンスの[プライバシーポリシー](https://subtube.cycle1223.com/privacy)もご覧ください。

SubTube は YouTube および Google とは関係がなく、これらによって承認されたものでもありません。

## コントリビュート

Issue とプルリクエストを歓迎します。開発環境の準備は [CONTRIBUTING.md](CONTRIBUTING.md) をご覧ください。
セキュリティの問題は [SECURITY.md](SECURITY.md) のとおり非公開で報告してください。

## ライセンス

SubTube は [Apache License 2.0](LICENSE) のもとで提供されるオープンソースソフトウェアです。
著作権表示は [NOTICE](NOTICE) にあります。
