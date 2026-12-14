# summit-mcp

[English README](./README.md)

**統合ではなく、合議を。** summit-mcp は、AIの「席」が議長のもとで構造化された会議を行うための MCP サーバーです。各席は独自の接続方法・文脈契約・ドライバを持ち、最終承認は人間が行います。

> **APIキーは不要です。** 会議は、手持ちの CLI サブスクリプション（Codex / Claude Code）だけでも回せます。さらに、OpenAI互換エンドポイントの席（クラウドAPIや、Ollama / LM Studio / vLLM などのローカルモデル）も同じランナーが自動実行します。

多くの「AIカウンシル」系ツールは複数の*モデル*を混ぜて回答を統合します。summit-mcp が多様化させるのは**文脈**です。リポジトリを読んだ CLI コーディングエージェント、APIモデル、ローカルモデルが、それぞれ「何を見てよいか・何を共有してよいか」を定めた文脈契約のもとで同じ卓に着きます。ラウンドはバリア同期（R0＝独立回答、R1＝相互批判）で進み、各主張には「覆る条件」の明記が求められ、議長がゲート判定と統合を行い、人間の承認まで何も確定しません。

## クイックスタート

要件：Node.js 22+、および席ドライバが最低1つ（CLI席なら Codex または Claude Code の CLI、API／ローカル席なら OpenAI互換エンドポイント）。

```sh
npm install
npm run build
```

設定して起動します（stdio トランスポート）。

```sh
export COUNCIL_PRINCIPAL=operator            # 必須：ホストの principal
export COUNCIL_HUMAN_PRINCIPALS=operator     # 人間として扱う principal
node dist/mcp/server.js
```

MCP クライアントへの登録例：

```json
{
  "mcpServers": {
    "summit": {
      "command": "node",
      "args": ["/path/to/summit-mcp/dist/mcp/server.js"],
      "env": { "COUNCIL_PRINCIPAL": "operator", "COUNCIL_HUMAN_PRINCIPALS": "operator" }
    }
  }
}
```

あとは `council.create_meeting` で会議を作り、`council.run_meeting` で実行します。ランナーが設定済みの全席をラウンドに通し、`AWAITING_APPROVAL` で停止します。そこで人間が `council.approve` を呼びます。

## 席とドライバ

席は**接続方法**で定義されます（完全な形式は [docs/seat-definitions.md](./docs/seat-definitions.md)、英語）。

| 接続 | ドライバ | 設定 |
| --- | --- | --- |
| `cli` | Codex / Claude Code CLI のサブプロセス（席の `role`：`codex-cli` / `claude-code-cli`） | ホストに CLI をインストールしサインインしておく |
| `api` | OpenAI互換 chat-completions エンドポイント | `COUNCIL_API_BASE_URL`、`COUNCIL_API_MODEL`、`COUNCIL_API_KEY`（任意） |
| `local` | OpenAI互換のローカルサーバ（Ollama / LM Studio / vLLM） | `COUNCIL_LOCAL_BASE_URL`、`COUNCIL_LOCAL_MODEL`、`COUNCIL_LOCAL_API_KEY`（任意） |
| `web` | 手渡し — 回答は参加者が転記し、確認（attest）する | `council.transcribe_web_seat`、`council.submit_attest` |

API／ローカルの種別は、ベースURLとモデルの両方が設定された場合にだけ利用可能になります。未設定の種別の席で会議を作る・実行すると `seat_kind_unavailable` で失敗します。APIキーは Bearer ヘッダとしてのみ送られ、ログやエラーメッセージには含まれません。実行境界 `COUNCIL_EXECUTION_TIMEOUT_MS` と `COUNCIL_EXECUTION_OUTPUT_LIMIT_BYTES` は全ドライバ共通です。

エンドポイント例：

- OpenAI：`COUNCIL_API_BASE_URL=https://api.openai.com/v1`、`COUNCIL_API_MODEL=<model>`、`COUNCIL_API_KEY=<your key>`
- Ollama：`COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:11434/v1`、`COUNCIL_LOCAL_MODEL=<model>`（キー不要）
- LM Studio：`COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:1234/v1`、`COUNCIL_LOCAL_MODEL=<model>`（キー不要）
- vLLM：`COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:8000/v1`、`COUNCIL_LOCAL_MODEL=<model>`（サーバが要求する場合のみキー）

**人格（ペルソナ）。** 席には `persona_id` で人格パッケージ（蒸留された視点プロファイル）を持たせられます。summit-mcp に人格パッケージは**同梱されません**。自分のパッケージを用意し、`COUNCIL_PERSONAS_DIR` で指してください。形式は [docs/seat-definitions.md](./docs/seat-definitions.md) に規定しています。人格席は投票権のない視点席として参加します。

## 現在の制限：議長は CLI で動きます

組み込みランナーは、**議長**の処理（ゲート判定と統合）を CLI ドライバで実行します。既定は Codex、`COUNCIL_CHAIR_DRIVER=claude` で Claude Code です。席はすべて API／ローカルでも構いませんが、会議を最後まで自動で回すには、議長用にどちらかの CLI がホストに必要です。（`council.chair_gate`、`council.synthesize` など個別のツールは、ランナーを使わず自分のアプリケーションから段階的に駆動することもできます。）

## ツール一覧

`council.create_meeting`、`council.run_meeting`、`council.open_round`、`council.submit_answer`、`council.submit_flash`、`council.transcribe_web_seat`、`council.submit_attest`、`council.get_state`、`council.get_packets`、`council.declare_absent`、`council.waive_seat`、`council.chair_gate`、`council.synthesize`、`council.approve`、`council.get_quota`、`council.confirm_share`、`council.update_setup`、`council.post_message`。

## 設定

| 変数 | 意味 |
| --- | --- |
| `COUNCIL_PRINCIPAL` | 必須。サーバーが acting する principal。 |
| `COUNCIL_HOME` | 会議ストアのディレクトリ。既定：`~/.council-tool`。 |
| `COUNCIL_HUMAN_PRINCIPALS` | 人間参加者として扱う principal（カンマ区切り）。 |
| `COUNCIL_CHAIR_DRIVER` | 議長ドライバ：`codex`（既定）または `claude`。 |
| `COUNCIL_PERSONAS_DIR` | 人格パッケージのディレクトリ（既定：パッケージルート横の `personas/`）。 |
| `COUNCIL_API_*` / `COUNCIL_LOCAL_*` | OpenAI互換の席エンドポイント（上記）。 |
| `COUNCIL_EXECUTION_TIMEOUT_MS`、`COUNCIL_EXECUTION_OUTPUT_LIMIT_BYTES` | 全ドライバ共通の実行境界。 |

## アカウントと CLI は自分のものを

summit-mcp は bring-your-own-subscription です。**自分で**インストールした公式の Codex / Claude Code CLI を、無改造のまま、**自分の**アカウントで各 CLI 自身のログインフローでサインインして使います。サーバーが資格情報を見たり、保存したり、送信したりすることはなく、APIキーを内蔵せず、どちらのベンダーのバイナリも同梱しません。

各 CLI の利用はベンダー自身の規約に従います。Codex は [OpenAI の利用規約](https://openai.com/policies/terms-of-use)、Claude Code は [Anthropic の Consumer Terms](https://www.anthropic.com/legal/consumer-terms) と [Claude Code のリーガルノート](https://code.claude.com/docs/en/legal-and-compliance) です。席の自動化の前に読んでください。特に Anthropic は、開発者向けの経路として APIキー認証（Commercial Terms）を指定し、他人のためにサブスクリプション資格情報を経由させることを制限しています。製品を作る場合や他人のために席を回す場合は、APIキー席を使ってください。本プロジェクトは OpenAI / Anthropic のいずれとも提携・推奨関係にありません。

## 開発

```sh
npm test
```

## ライセンス

MIT — [LICENSE](./LICENSE) を参照。
