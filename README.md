# アラーム対応を JavaScript の Business Rule で実装する

このブランチは初期の JavaScript 中心の実装を公開用に移植したものです。[Workflow Studio 版](https://github.com/ryosukeeee/servicenow-itsm-poc-public/tree/main) と比較するには、まず [process.js](src/server/process.js) を開いてください。

## システム全体

```mermaid
flowchart TD
    A[pytest 監視モック] --> B[受信 API]
    B -->|重複| C[既存 ID を返す]
    B -->|新規| D[PoC Alarm 作成]
    D --> E[Workflow Studio で ready に更新]
    E --> F[Business Rule で Incident 起票]
    F --> G[RESTMessageV2 で FastAPI に確認]
    G --> H[判定と Work notes 記録]
    H --> I[done への遷移でテスト通知生成]
```

| ファイル | 役割 |
|---|---|
| [alarm.now.ts](src/fluent/alarm.now.ts) | テーブル、一意索引、REST、起動用フロー、Business Rule、通知の Fluent 定義 |
| [receive.js](src/server/receive.js) | ロール・入力の検証と重複排除 |
| [process.js](src/server/process.js) | 起票、外部通信、3分類、記録 |
| [main.py](mock/main.py) | 正常性確認 API モック |
| [test_pdi.py](tests/test_pdi.py) | アラーム送信、並列再送、判定と通知の検証 |

## 1. アラームを送る監視役

監視製品を接続する代わりに、pytest がイベント ID を毎回発行し、同じ JSON を並列で 2 回、続けて 1 回送る。常駐監視や実障害の検出は行わない。受信側はロールと入力を検査し、テーブルの複合一意索引で同時起票を防ぐ。

| フィールド | 例 | 用途 |
|---|---|---|
| source | test | テスト監視元。test と test2 を許可 |
| event_id | down-001 | 監視元ごとの一意キー。英小文字、数字、ハイフンで 1〜64 文字 |
| summary | Synthetic alert | Incident の説明文。空白のみは不可、160 文字以内 |

## 2. 独立した正常性確認 API

FastAPI はリクエストごとに固定の応答を返す。テストの再現性を保つため、イベント ID の先頭部分でシナリオを選ぶ。許可リスト外の値は unknown とする。外部から任意の URL は指定できない。

| GET /health/ の末尾 | モックの応答 | 記録する理由 | 判定 |
|---|---|---|---|
| ok | 200、status が ok | ok | 正常 |
| down | 200、status が down | down | 異常 |
| unknown | 200、status が unknown | invalid response | 判定不能 |
| bad | 200、壊れた JSON | invalid response | 判定不能 |
| error | HTTP 503 | HTTP 503 | 判定不能 |
| slow | 7 秒後に正常応答 | connection（5 秒のタイムアウト設定） | 判定不能 |

ローカル起動は依存関係の導入後に `uvicorn mock.main:app --port 8000`。PDI から呼ぶ際は [Render 公開手順](docs/render.md) に従う。休止後は /health/ok の応答を確認してからテストする。

## 3. Business Rule の動作

Workflow Studio の Dispatch test alarm は、作成されたアラームの phase を ready に更新します。更新前に Process queued test alarm が実行され、queued からの遷移で Incident 参照が空のときだけ起票します。通知は判定にかかわらず架空のテストユーザー向けに生成します。main で追加した利用者・開発者別の通知は含みません。

この公開版は元の検証環境からスコープと ID を変更しています。同一スコープへの両版の重ね入れは避け、比較には別の作業コピーと独立した検証環境を使用してください。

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

PDI 専用の SN_INSTANCE_URL、SN_USERNAME、SN_PASSWORD を開発環境のシークレットとして設定する。デバッグ出力とシェルのトレースを無効にする。メール送信停止を維持する。テスト用 Incident でも標準通知が動く可能性がある。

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
