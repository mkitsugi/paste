# Pastit

macOS向けのクリップボードマネージャーアプリ。

## 機能

- クリップボード履歴の自動保存（テキスト、画像、HTML、RTF、ファイルに対応）
- グローバルショートカットでパネルを素早く呼び出し
- 検索機能で過去のコピー履歴をすぐに見つける
- ピン留め機能で重要なアイテムを固定
- コピー元アプリの記録・表示
- URLの場合はOGP画像をプレビュー表示
- SQLiteによるデータ永続化

## 技術スタック

- Electron
- React + TypeScript
- Vite
- Tailwind CSS
- better-sqlite3
- zustand

## セットアップ

```bash
# 依存関係のインストール
pnpm install

# ネイティブモジュールのリビルド（必要な場合）
pnpm exec electron-rebuild
```

## 起動方法

```bash
# 開発モード
pnpm dev

# ビルド（プロダクション用アプリを生成）
pnpm build
```

## macOSの権限設定

ペースト機能を使用するには、アクセシビリティ権限が必要です。

**設定 > プライバシーとセキュリティ > アクセシビリティ** でアプリに権限を付与してください。

## ディレクトリ構成

```
pastit/
├── electron/           # Electronメインプロセス
│   ├── main.ts         # エントリーポイント
│   ├── preload.ts      # プリロードスクリプト
│   ├── database/       # SQLiteデータベース関連
│   ├── clipboard/      # クリップボード監視・ペースト処理
│   ├── window/         # パネルウィンドウ管理
│   └── shortcuts/      # グローバルショートカット
├── src/                # Reactフロントエンド
│   ├── components/     # UIコンポーネント
│   ├── hooks/          # カスタムフック
│   ├── stores/         # zustandストア
│   └── types/          # 型定義
└── dist-electron/      # ビルド出力（Electron）
```
