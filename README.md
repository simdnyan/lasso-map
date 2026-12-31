# Lassomap

お題ごとに地図上を投げ縄で囲い、自分の感覚を 1:1 画像として SNS シェアできる Web サービス。

## 主な機能（Standalone 版）

- **投げ縄フリーハンド描画**: マウス・タッチ対応で地図上をなぞるだけで範囲を選択
- **背景地図切替**: 国土地理院（淡色 / 標準 / 航空写真）と OpenStreetMap（OpenFreeMap）をワンクリック切替
- **主要ランドマーク（目印）表示**: お題ごとの目印を最前面に描画（ON/OFF 切替可能）
- **1:1 SNS シェア画像生成**: `わたしの「$area」` タイトル付き PNG 画像を書き出し・X ポスト作成

## ローカル起動

```bash
npm install
npm run dev
```

## GitHub Pages へのデプロイ

1. GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定
2. `main` ブランチへ push すると `.github/workflows/deploy.yml` により自動でビルド＆デプロイされます（公開 URL: `https://simdnyan.github.io/lasso-map/`）

## 将来のバックエンド（DB）移行方針

データアクセスは `src/types/lasso.ts` の `TopicRepository` インターフェースで抽象化しており、将来 Cloudflare Workers (Hono) + D1 または Supabase へ移行して集合知ヒートマップを有効化する際も、`src/repositories/index.ts` の差し替えでスムーズに拡張できます。
