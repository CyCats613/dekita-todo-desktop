# できた！ - がんばりが見えるToDo（Windowsデスクトップ版）

> **2026年12月に配布を終了しました。** このリポジトリはアーカイブ（読み取り専用）です。お使いのアプリはそのまま動きますが、今後の更新はありません。
> Distribution ended in December 2026. This repository is archived and read-only.

タスクを完了するたびに文字が一文字ずつ落ちて積み重なるToDoアプリ「できた！」のWindowsデスクトップ版です。
付箋のように使える常時最前面のミニウィンドウ、タスクトレイ常駐に対応しています。

- 紹介ページ・インストーラ配布: https://kanana-studio.com/dekita/
- Android版 (Google Play): https://play.google.com/store/apps/details?id=com.kananagames.tsumitodo

このリポジトリは、配布しているインストーラが安全であることを第三者が検証できるように、
アプリの全ソースコードを公開するものです（MITライセンス）。

## 特徴

- **積もる文字演出** — 完了したタスクの文字が物理演算で落下・堆積
- **付箋ウィンドウ** — フレームレスの小型ウィンドウを何枚でもデスクトップに配置。常に手前に表示の切り替え、位置・サイズの記憶
- **タスクトレイ常駐** — 全ウィンドウを閉じても常駐（初回は常駐している旨をトレイ通知でお知らせします）。完全に終了するにはトレイアイコンを右クリック →「終了」。Windows起動時の自動起動もトレイメニューから設定可能
- **日本語 / English** — 設定画面から即時切替。インストーラも言語選択に対応
- **月別履歴・季節の背景・リマインダー**
- **完全ローカル動作** — アカウント不要・広告なし・外部通信なし。データはすべて端末内（localStorage）に保存。JSONバックアップ/インポート対応

## プライバシー・安全性

- 本アプリはネットワーク通信を一切行いません（`main.js` / `preload.js` / `renderer/` を確認できます）
- データの保存先はローカルのみ: タスクデータはlocalStorage、ウィンドウ状態は `%APPDATA%\Dekita ToDo\window-state.json`
- プライバシーポリシー: https://kanana-studio.com/privacy.html

## 構成

| ファイル | 役割 |
|---|---|
| `main.js` | Electronメインプロセス。ウィンドウ管理・トレイ常駐・状態の保存/復元 |
| `preload.js` | contextBridgeで最小限のウィンドウ操作APIを公開 |
| `renderer/index.html` | アプリ本体（Android版と共通のシングルファイルHTML） |
| `renderer/desktop.js` | デスクトップ用パッチ（付箋ボタン・ウィンドウ間同期） |
| `renderer/sticky.html` | 付箋ウィンドウ |

## ビルド方法（配布物の検証）

Node.js 20以降で:

```
npm install
npm run dist
```

`dist/DekitaTodo-Setup-<version>.exe` が生成されます。
開発実行は `npm start`、起動スモークテストは環境変数 `DEKITA_SMOKE=1` を付けて起動します。

補足:
- electron-builderのwinCodeSignキャッシュ展開がsymlinkエラーになる環境（非管理者）では、
  キャッシュの7zを手動で `winCodeSign-2.6.0` フォルダに展開すればビルドが通ります（macOS用dylibのリンク失敗は無害）。
- 配布インストーラは電子署名を行っていないため、初回実行時にSmartScreen警告が表示されます。
  配布ページ記載のSHA-256と `Get-FileHash` の結果を照合することで、改ざんの有無を確認できます。

## ライセンス

[MIT](LICENSE) © 2026 Kanana Studio
