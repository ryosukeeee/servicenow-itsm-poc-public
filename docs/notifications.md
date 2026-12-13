# 判定結果の通知

Incident の Caller は架空の itops.poc.test に固定する。通知用のアカウントはログインをロックし、権限を付与しない。API の呼び出し元はメールアドレスを指定できない。

| 判定 | 専用ユーザー | 件名の要旨 | 伝える内容 |
|---|---|---|---|
| 正常 | itops.poc.user | サービスは正常に動作しています | 現在の確認結果と、問題が続く場合に伝える情報 |
| 異常 | itops.poc.user | サービスが正常に動作していません | 操作への影響と二重登録を防ぐ手順。未確認の復旧予定は記載しない |
| 判定不能 | itops.poc.developer | サービス稼働状況の詳細調査依頼 | 監視元、イベント ID、判定理由、調査手順、Work notes への記録依頼 |

全件の件名に【PoCテスト】と Incident 番号を付ける。利用者には監視イベント ID や内部エラーを送らない。判定不能の場合は開発者だけに連絡する。

## 宛先の設定と確認

環境変数 POC_USER_EMAIL と POC_DEVELOPER_EMAIL をそれぞれ指定のテスト用アドレスに設定してから python scripts/prepare.py を実行する。既存の同名ユーザーとメールアドレスが一致しない場合は処理を停止する。認証情報や宛先一覧はリポジトリに保存しない。

PDI で PoC Alarm の notify_to、Incident の Caller を比較する。通知条件と文面は Notifications で PoC service available、PoC service disruption、PoC investigation request を検索する。生成結果は sys_email の instance がアラーム ID と一致するものを確認する。send-ready は配送完了を示さない。標準通知や旧テストの一括配送を避けるため、PDI の SMTP は有効化しない。

2026-12-13 に PDI と Render で 7 テスト合格。正常・異常・判定不能の 6 ケースで宛先、件名、本文、CC/BCC が空であることを検証し、未認証・不正入力拒否も確認した。SMTP は無効で実配送は含まない。
