# 構成と詳細設計

Brazil Patch 2m の PDI へ最小アプリ導入後に実装。

## 受付から通知まで

1. 監視テスト用ロールで認証する Scripted REST API に POST /api/x_demo_itops/alarms/v1/events を送る。source と event_id はそれぞれ test または test2 と、1〜64 文字の英小文字・数字・ハイフン、summary は必須で 160 文字以下。テスト用 source のみ許可する。不正入力は 400。追加のフィールドは無視する。
2. x_demo_itops_alarm に source、event_id、summary、処理状態、Incident 参照、判定、理由を保存する。source と event_id の複合一意索引で並行受信を制御する。新規は 202 とアラーム ID、競合時は再検索で既存行を確認できた場合のみ 200 と同じ ID を返す。その他の保存失敗は 500。
3. Workflow Studio で作成時のみ起動する非同期フローを使う。挿入前の Business Rule が送信停止と宛先を検証し、queued を設定する。フローの Create Record で起票し、Update Record で checking に進む。Incident にテスト用接頭辞とアラーム ID を記録し、参照を保存する。起票後の処理失敗では再起票しない。参照保存に失敗した場合は自動再実行を止め、ID で照合する。
4. Custom Action の Script Step から RESTMessageV2 で固定 HTTPS 接続先の FastAPI GET /health/{scenario}（event_id の先頭から最初のハイフンまでを許可リストと照合。未定義なら unknown） を呼ぶ。タイムアウトは 5 秒。HTTP 200 の JSON で status が ok なら正常、down なら異常。その他の値、非 200、不正 JSON、通信例外は判定不能。応答本文を保存せず Work notes に判定と定型理由を追記する。
5. 判定別の件名と本文でテストユーザーに通知を生成する。実送信が無効で、既存の Incident 通知も外部へ配送されないことを事前確認する。Caller を架空のユーザーに固定し、通知先には判定別の専用ユーザーを参照する。[通知設定](notifications.md)を参照。

## 管理範囲と検証

SDK 4.15.0 の Table 型で一意索引、Flow 型でフロー定義の存在を確認した。SDK が Flow を有効化し EmailNotification を登録した。Incident 作成と更新に手動の権限変更は不要だった。テストユーザーは Python で準備し、接続先は環境別のプロパティとして管理する。PDI の起動、認証ストア、外部 API の公開と TLS はアプリ外で管理する。標準テーブルの定義変更や IntegrationHub の REST ステップは予定しない。

pytest からテスト別の一意 ID で POST し、各段階で最大 180 秒間、テーブル API で処理完了を待つ。正常・異常・未知値・不正 JSON・HTTP 503・遅延について Incident 参照、sys_journal_field の work_notes、sys_email の宛先と件名を照合する。同一キーの逐次および並行送信でアラーム、Incident、PoC 通知が各 1 件となること、認証なしと入力不備でデータが残らないことも確認する。

## 実測結果と制限

2026-12-12 に FastAPI の 6 ケース、PDI の並行・逐次再送と通信失敗時の判定、未認証・不正入力拒否を検証した。旧構成のフロー有効化 1/1。その後 Render との HTTPS 疎通も検証した。別 source の比較は未検証。PDI が通知イベントを処理するまで約 90 秒を要した。SMTP 送信は無効のまま維持する。処理失敗時の自動再実行は行わず、phase と Incident の短い説明にあるアラーム ID で確認する。

## 旧構成の Render 接続後の結合テスト（2026-12-12）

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

## Workflow Studio 移行後（2026-12-12）

旧 Business Rule は同じ ID で挿入時の安全確認に変更した。従来の process.js は廃止し、外部通信だけを Custom Action に切り出した。フローと Action の有効化は 2/2。結合テストは 7 件合格し、Caller と説明文の一致も確認した。
