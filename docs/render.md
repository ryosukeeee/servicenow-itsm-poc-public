# FastAPI を Render で公開する

1. [Render](https://dashboard.render.com/) に登録し、GitHub 連携で自分のフォークのみを許可する。
2. New → Blueprint で main の render.yaml を選ぶ。Web Service のプランが Free であることを確認して適用する。Free が表示されなければ中止し、[無料枠の条件](https://render.com/docs/free)を確認する。
3. 発行された https://サービス名.onrender.com/health/ok で JSON の status が ok になるまで待つ。休止からの復帰直後はタイムアウトすることがある。
4. PDI のアプリケーションスコープを IT Operations PoC に切り替え、sys_properties.list から文字列プロパティ x_demo_itops.health_url を作成する。値は上記 HTTPS のホストまで。末尾の / やパスは付けない。
5. LIVE_MOCK=1 RUN_PDI=1 python -m pytest -q tests/test_pdi.py を実行する。

公開 API はテスト専用。PDI の認証情報は Render に登録しない。API に顧客データを渡さない。利用後はサービスを停止し、プロパティを空にする。
