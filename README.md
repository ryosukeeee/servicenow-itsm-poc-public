# アラームから Incident までを Workflow Studio で追う

監視アラームの受信から、再確認、担当者への通知生成までを ServiceNow PDI で試す PoC。たとえば `down-001` を送ると、Incident を 1 件作り、外部 API に再確認し、Work notes に `[ITOPS] 異常 (down)` を追記する。同じアラームを再送しても起票は増えない。

> 公開用サンプルです。元の検証環境の履歴、接続情報、レコード ID は含めていません。本文と設計書の PDI 実測値は元の構成で取得しました。公開版は別のアプリとして導入してください。

## システム全体

```mermaid
sequenceDiagram
    participant M as 監視役の pytest
    participant R as Scripted REST API
    participant A as PoC Alarm
    participant F as Workflow Studio
    participant I as Incident
    participant H as FastAPI on Render
    participant N as 通知エンジン
    M->>R: POST source, event_id, summary
    R->>A: source と event_id で照合
    alt 既存
        R-->>M: 200 既存のアラームID
    else 新規
        R->>A: queued で保存
        R-->>M: 202 新規のアラームID
        A-->>F: 作成時トリガー
        F->>I: 起票
        F->>A: Incident 参照を保存
        F->>H: GET /health/down
        H-->>F: status = down
        F->>I: Work notes に異常を追記
        F->>A: 判定と理由を保存して done
        A-->>N: 判定に応じて利用者または開発者へ通知
    end
```

HTTP 202 は受付完了を示す。判定と通知は非同期で進む。監視側が送るのはテストデータのみで、Render に渡るのは固定のシナリオ名だけ。

## リポジトリ構成

| パス | 役割 |
|---|---|
| [tests/test_pdi.py](tests/test_pdi.py) | 監視システム役の送信処理と、PDI の実レコードを検証する結合テスト |
| [mock/main.py](mock/main.py) · [render.yaml](render.yaml) | 疑似正常性確認 API と Render のデプロイ定義 |
| [tests/test_mock.py](tests/test_mock.py) | FastAPI 単体で 6 通りの応答を確認 |
| [src/fluent/alarm.now.ts](src/fluent/alarm.now.ts) | テーブル、一意索引、ロール、REST ルート、受信と宛先選択の Business Rule |
| [src/fluent/dispatch.now.ts](src/fluent/dispatch.now.ts) | Workflow Studio のトリガー、起票、再確認、分岐、更新 |
| [src/fluent/health.now.ts](src/fluent/health.now.ts) | Custom Action の入出力と Script Step |
| [src/server](src/server) | 受信の receive.js、安全確認の guard.js、外部通信の health-check.js、宛先選択の route.js |
| `src/fluent/generated/keys.ts`（ビルド時生成） · [now.config.json](now.config.json) | 再デプロイ時に設定レコードとアプリの ID を維持 |
| [scripts](scripts) · [docs](docs) | PDI 準備、導入、取り込み確認、設計と検証結果 |

## 1. アラームを送る監視役

監視製品を接続する代わりに、pytest がイベント ID を毎回発行し、同じ JSON を並列で 2 回、続けて 1 回送る。常駐監視や実障害の検出は行わない。受信側はロールと入力を検査し、テーブルの複合一意索引で同時起票を防ぐ。

| フィールド | 例 | 用途 |
|---|---|---|
| source | test | テスト監視元。test と test2 を許可 |
| event_id | down-001 | 監視元ごとの一意キー。英小文字、数字、ハイフンで 1〜64 文字 |
| summary | Synthetic alert | Incident の説明文。空白のみは不可、160 文字以内 |

## 2. 独立した正常性確認 API

FastAPI はリクエストごとに固定の応答を返す。テストの再現性を保つため、イベント ID の先頭部分でシナリオを選ぶ。許可リスト外の値は unknown とする。外部から任意の URL は指定できない。

| GET /health/ の末尾 | モックの応答 | Action の result | フロー判定 |
|---|---|---|---|
| ok | 200、status が ok | ok | 正常 |
| down | 200、status が down | down | 異常 |
| unknown | 200、status が unknown | invalid response | 判定不能 |
| bad | 200、壊れた JSON | invalid response | 判定不能 |
| error | HTTP 503 | HTTP 503 | 判定不能 |
| slow | 7 秒後に正常応答 | connection（5 秒のタイムアウト設定） | 判定不能 |

ローカル起動は依存関係の導入後に `uvicorn mock.main:app --port 8000`。PDI から呼ぶ際は [Render 公開手順](docs/render.md) に従う。休止後は /health/ok の応答を確認してからテストする。

## 3. ServiceNow のローコード実装

PDI の All から Workflow Studio → Flows → **Dispatch test alarm** を開く。次の図は各分岐内の 2 回の Update Record をまとめて示す。

```mermaid
flowchart TD
    T[PoC Alarm 作成] --> I[Create Record: Incident]
    I --> L[Update Record: Incident 参照と checking]
    L --> C[Custom Action: Check test service health]
    C --> D{result}
    D -->|ok| O[正常]
    D -->|down| E[異常]
    D -->|その他| U[判定不能]
    O --> W[Incident の Work notes を追記]
    E --> W
    U --> W
    W --> A[Alarm に verdict と reason を保存し done]
    A -. 更新を検知 .-> N[Notification: PoC health result]
```

- **フローの前**に Business Rule が SMTP 停止とテストユーザーのメールアドレスを確認する。不一致なら新規保存を中止する。
- **フロー内**ではデータピルで作成した Incident と Action の結果を後続のブロックに渡す。外部呼び出しには Script Step の RESTMessageV2 を使い、IntegrationHub の REST ステップは使用しない。
- **フローの後**に通知エンジンが done への遷移を検出する。正常・異常は利用者へ、判定不能は開発者へ通知する。[通知の設定と内容](docs/notifications.md) と [文面の定義](src/fluent/notifications.now.ts) を参照。
- **追跡方法**は All で `x_demo_itops_alarm.list` を開き、event_id を検索する。incident 参照から Activity の Work notes へ進む。途中で止まった場合はフロー実行履歴と phase、Incident の短い説明にあるアラーム ID を照合する。

## GitHub と GUI の往復

```mermaid
flowchart LR
    G[GitHub の Fluent 定義] --> B[SDK build]
    B --> P[SDK install と有効化]
    P --> W[Workflow Studio]
    W --> T[SDK transform で一時コピーに取り込み]
    T --> R[再ビルドと差分レビュー]
    R -->|必要な変更のみコミット| G
```

GitHub を正本とする。GUI を変更した場合は再デプロイ前にリポジトリ直下で `bash scripts/review-pdi.sh` を実行する。出力された一時ディレクトリと手元の src を比較し、意図した変更だけを反映する。変換結果にはスナップショットやスコープ間権限も含まれるため、一括で上書きしない。検証済みの範囲はデプロイ済み定義の取り込みと再ビルドまで。GUI で個別に編集した定義の完全な往復は未検証。

Brazil Patch 2m の PDI 向け。スコープ x_demo_itops。公式 SDK 4.15.0、Node 24.22.3、Python 3.12 で検証。別の PDI ではベンダー接頭辞とアプリ ID の再検討が必要。

## セットアップ

Git でクローンした作業コピーを使う。ローカルで試すだけなら PDI の設定は不要。

```sh
npm ci
npm run build
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-test.txt
python -m pytest -q tests/test_environment.py tests/test_mock.py
```

### 自分の PDI に導入する場合

初回だけ、未使用の作業コピーで `python scripts/init_scope.py <vendor_prefix>` を実行する。引数には PDI のシステムプロパティ `glide.appcreator.company.code` の値を指定する。例示用の `x_demo_itops` は以降、設定したスコープに読み替える。既存のアプリとスコープが重複しないことを確認する。変更した構成は自分の非公開リポジトリで管理し、環境固有の変更を公開しない。

PDI 専用の SN_INSTANCE_URL、SN_USERNAME、SN_PASSWORD を開発環境のシークレットとして設定する。通知先の POC_USER_EMAIL と POC_DEVELOPER_EMAIL も設定する。デバッグ出力とシェルのトレースを無効にする。メール送信停止を維持する。テスト用 Incident でも標準通知が動く可能性がある。

```sh
npm ci
npm run build -- --no-update-check
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-test.txt
python scripts/prepare.py
bash scripts/deploy.sh
python -m pytest -q tests/test_mock.py
RUN_PDI=1 python -m pytest -q tests/test_pdi.py
```

prepare.py は SMTP 送信停止を確認し、専用ユーザーを作成する。deploy.sh は URL の画面パスを除去して SDK の CI 認証に渡す。SDK のフロー有効化結果を確認する。初回ビルドで生成された keys.ts は各自の非公開リポジトリで git add -f src/fluent/generated/keys.ts により管理する。

## REST テスト

認証済みで x_demo_itops.ingest ロールを持つユーザーまたは PDI 管理者から POST /api/x_demo_itops/alarms/v1/events に application/json で送る。

```json
{"source":"test","event_id":"ok-001","summary":"Synthetic alert"}
```

新規は 202、同じ source と event_id の再送は 200。処理は非同期で、結果は PoC Alarm と Incident の Work notes で確認する。テストデータは検証用に残る。

接続先の設定後、全ケースの実行には `LIVE_MOCK=1 RUN_PDI=1 python -m pytest -q tests/test_pdi.py` を使用する。LIVE_MOCK を省略すると unknown のみと拒否テストを実行する。外部 API 未設定時は予約ドメイン health.invalid への通信失敗を検証する。[Render 公開手順](docs/render.md)で接続後、LIVE_MOCK=1 を追加すると全ケースを実行できる。[詳細設計](docs/design.md)

## ライセンス

[MIT License](LICENSE)
