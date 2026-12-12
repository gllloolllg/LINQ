# LINQ

GitHub Pages で配信するスマホ用スパイゲームです。端末間の同期には Firebase Realtime Database を使います。

## Firebase の設定

1. プロジェクト `linq-3d3cc` に登録したウェブアプリの Firebase SDK 構成を `firebase-config.js` に設定します。サービスアカウントキーは不要です。
2. Firebase Authentication のログイン方法で「匿名」を有効にします。プレイヤーがログイン操作をする必要はありません。
3. Realtime Database の「ルール」に `database.rules.json` の内容を貼り付けて公開します。または、プロジェクトへの権限がある Firebase CLI から `firebase deploy --only database --project linq-3d3cc` を実行します。

## ルームの動作

ホストが最初にページを開くと、端末内でルーム番号を生成します。「QRコード」を押すと接続して参加用QRを表示し、参加者がそのリンクを初めて開くとデータベースにルームが作られます。

参加者名と得点はルーム内で共有されます。抽選結果とヒントはプレイヤーごとに保存され、自分の情報だけを取得できます。抽選・画面進行・得点の変更はホストが行います。
