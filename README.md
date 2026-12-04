# ニンゲン広告社 公式サイト — 切り絵リニューアル版

LINEスタンプの切り絵世界を軸に再設計した、Vercel向けの公式サイトです。主目的はおたよりの受付で、トップ直下にフォームを配置しています。トップのおたより・Spotify・Apple・Amazon Musicの入口は同じ大きさのボタンで表示し、おたよりは番組の赤、Spotifyは緑、Apple Podcastsは紫、Amazon Musicはシアンで区別します。中段の聴取リンクにもAmazon Musicを掲載しています。「番組について」の直後に、編集部が選んだ「はじめての方へ」の3本を掲載しています。

## LINEスタンプ

社員紹介の直後に「ニンゲン広告社の口癖」（全8種）の紹介と販売リンクを掲載しています。

- 販売ページ: https://line.me/S/sticker/38163431
- 紹介画像: `assets/line-sticker-*.png`（販売ページで公開されているモッちゃん・ヒサシ・ナガコ「うーわ！」・せっちゃんの4点）
- クリック計測: `LINE sticker click`（紹介セクション・フッター）

## エピソードの自動更新

- 最新3話APIと静的生成は同じRSSパーサーを使います。
- GitHub Actionsの `Refresh podcast episodes` が毎時17分（UTC）にRSSを確認します。GitHub側の混雑により実行が遅れる場合があります。
- 内容に変更があった場合だけ、トップの最新3話・全エピソード・一覧・sitemap・文字起こしキャッシュを生成し、mainに更新をコミットします。Vercelの既存Git連携が再デプロイします。
- 新着回が再デプロイより先に最新3話へ出ても、`/episodes/episode-…` をオンデマンド生成するため、詳細リンクを開けます。既存の静的ページを優先します。
- RSS取得失敗時は直前の正常なデータまたはビルド時キャッシュを使います。取得失敗中に未確認の回へアクセスした場合は503を返し、一時的な障害を404として固定しません。
- 手動更新はGitHub Actionsの `Run workflow`、または `npm run refresh:episodes`。RSSに変更がなければ生成・コミットしません。
- `npm test` はデプロイ後の新着回、RSS障害時の復旧、同時アクセス、未存在回を検証します。

切り絵の動きはロゴ・カード・社員紹介に限定し、OSの「視差効果を減らす」設定に従います。

## 構成

- `index.html`: 1ページ構成のサイト本体
- `styles.css`: レスポンシブデザイン
- `app.js`: モバイルナビゲーション
- `assets/ningen-kokokusha-wordmark-v4-red.png`: ヘッダー／トップ用の赤い正式ロゴタイプ
- `assets/ningen-kokokusha-wordmark-v4-white.png`: フッター用の白抜き透過ロゴタイプ
- `assets/ningen-kokokusha-five-characters-v4-hisashi-reclining.png`: 5人入りの別ロゴマーク
- `assets/hero-recording-kirie-v4-canonical-faces.png`: 収録中の切り絵トップ画像
- `assets/member-*-kirie-v*.png`: 文字を除いた社員別の切り絵素材（ヒロシを含む）
- `assets/presentation-kaidan.mp3`: Web限定音声「質疑応答」
- `assets/01.png`〜`08.png`, `main.png`: 元の切り絵キャラクター素材
- `api/episodes.js`: RSSから最新3話と詳細ページURLを返すVercel Function
- `api/episode.js`: 再デプロイ前の新着回をオンデマンド生成するVercel Function
- `lib/live-episodes.mjs`: RSSの共有キャッシュと障害時のフォールバック
- `.github/workflows/refresh-episodes.yml`: RSSの変更を定期検知して静的ページを更新
- `site.config.json`: サイトURL、RSS、Spotify番組URLの共通設定
- `data/episodes-cache.json`: RSS障害時の静的生成に使う正規化済みキャッシュ
- `scripts/build-episodes.mjs`: RSSからエピソード、50件単位の一覧、sitemap、robots、トップの最新3話を静的生成
- `scripts/run-function.mjs`: `api/episodes.js` をHTTP経由で確認するローカル関数ランナー
- `scripts/verify-deploy.mjs`: デプロイ後の全ルート、メタデータ、API、画像を検証
- `episodes/`: ビルド時だけ生成されるエピソードページと一覧（Git管理外）
- `sitemap.xml` / `robots.txt`: ビルド時に最新内容へ更新されるクロール入口
- `vercel.json`: Vercel用の静的サイト設定とビルドコマンド

## ローカル確認

先にエピソードページを生成し、静的サーバーで確認できます。最新話APIはVercel上で動作します。Vercelの正規URLは拡張子なしですが、標準の静的サーバーで個別ページを直接確認するときは `episodes/episode-278.html` のように `.html` を付けてください。

```bash
npm run build && python3 -m http.server 4173
```

Vercel Functionは別ターミナルで起動し、実際のHTTPレスポンスを確認できます。

```bash
npm run dev:function
curl http://127.0.0.1:4175/api/episodes
```

## Vercel

**計測開始の前提:** Vercelダッシュボードの対象プロジェクトで「Analytics」を有効化し、その後に再デプロイしてください。スクリプトを配置しただけでは計測は始まりません。

Framework Presetは `Other`、Build Commandは `vercel.json` の `node scripts/build-episodes.mjs`、Output Directoryは空欄です。独自ドメインへ変更するときは `site.config.json` の `siteUrl` だけを変更してください。

デプロイは次の順で進めます。

1. Preview用ブランチへpushし、VercelのPreview Deploymentを作成する。
2. Preview URLに対してデプロイ検証を実行する。
3. 全項目が成功してからmainへマージし、Production Deploymentを作成する。
4. Production URLでも同じ検証を実行する。

```bash
node scripts/verify-deploy.mjs https://preview-example.vercel.app
node scripts/verify-deploy.mjs https://ningen-kokokusha-promo-site.vercel.app
```

検証スクリプトは最大5リクエストを並行実行し、全エピソード、sitemap記載URL、API、リダイレクト、OGP、canonical、ヒーローAVIFを確認します。1項目でも失敗すると終了コード1になります。

PreviewでDeployment Protectionを有効にしている場合は、Vercelダッシュボードの「Settings」→「Deployment Protection」→「Protection Bypass for Automation」でシークレットを発行し、環境変数で検証スクリプトへ渡します。

```bash
export VERCEL_AUTOMATION_BYPASS_SECRET=xxxxxxxx
node scripts/verify-deploy.mjs https://preview-example.vercel.app
```

シークレットはリポジトリへコミットしないでください。

本番デプロイと全数検証が成功した後、sitemapの全URLをIndexNowへ通知できます。

```bash
npm run indexnow
```
