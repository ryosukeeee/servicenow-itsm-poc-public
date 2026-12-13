# 構成と詳細設計

Brazil Patch 2m の PDI へ最小アプリ導入後に実装。

## 受付から通知まで

1. 監視テスト用ロールで認証する Scripted REST API に POST /api/x_demo_itops/alarms/v1/events を送る。source と event_id はそれぞれ test または test2 と、1〜64 文字の英小文字・数字・ハイフン、summary は必須で 160 文字以下。テスト用 source のみ許可する。不正入力は 400。追加のフィールドは無視する。
2. x_demo_itops_alarm に source、event_id、summary、処理状態、Incident 参照、判定、理由を保存する。source と event_id の複合一意索引で並行受信を制御する。新規は 202 とアラーム ID、競合時は再検索で既存行を確認できた場合のみ 200 と同じ ID を返す。その他の保存失敗は 500。
3. 作成時フローが phase を ready に変更する。更新前の Business Rule が SMTP 停止と架空ユーザーを確認し、Incident を作成して参照を保存する。
4. process.js が RESTMessageV2 でシナリオ名だけを送信する。HTTP 200 で status が ok なら正常、down なら異常、それ以外は判定不能。Work notes の更新成功時に done にする。処理途中で止まった場合はアラーム ID で既存の Incident を照合する。
5. done への変更で PoC health result を生成する。宛先は itops@example.invalid に固定し、sys_email で検証する。

## 元の検証環境での結果

Brazil Patch 2m から Render 上のテスト API へ RESTMessageV2 で接続。pytest の PDI テスト 7 件がすべて合格した。6 ケースで各 2 並列送信と 1 再送を実行し、202 が 1 回、200 が 2 回、Incident と PoC の Work notes と通知がそれぞれ 1 件。残る 1 件では未認証と不正入力の拒否を検証した。

| ケース | 外部 HTTP 記録 | 判定 |
|---|---|---|
| ok | 200 | 正常 |
| down | 200 | 異常 |
| unknown | 200 | 判定不能 |
| bad | 200 | 判定不能 |
| error | 503 | 判定不能 |
| slow | -1 | 判定不能 |

slow のタイムアウト設定は 5000 ms、PDI の外部通信ログは 7076 ms。処理時間の上限を保証しない。遅延と通信失敗は同じ connection、未知値と不正 JSON は同じ invalid response に分類する。SMTP 停止中に itops@example.invalid 宛ての sys_email が 6 件生成され、すべて send-ready だった。実配送は検証対象外。送信を再開する前に標準通知を含むキューを確認する。
