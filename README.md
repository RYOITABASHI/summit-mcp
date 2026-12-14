# summit-mcp

[日本語版 README](./README.ja.md)

**Deliberation, not just aggregation.** summit-mcp is an MCP server that
runs structured meetings between AI *seats* — each with its own connection,
context contract, and driver — under a chair, with a human holding final
approval.

> **No API key required.** A meeting can run entirely on the CLI
> subscriptions you already have (Codex / Claude Code), and seats backed by
> OpenAI-compatible endpoints — cloud APIs or local models such as Ollama,
> LM Studio, and vLLM — are executed automatically by the same runner.

Most "AI council" tools mix several *models* and merge their answers.
summit-mcp diversifies something else: **context**. A seat can be a CLI
coding agent that has read your repository, an API model, or a local model —
each bound by an explicit context contract that defines what it can see and
what may be shared. Rounds are barrier-synchronized (R0 independent answers,
then R1 mutual critique), every claim must state the condition under which
it would reverse, the chair gates and synthesizes, and nothing is final
until a human approves.

## Quick start

Requirements: Node.js 22+, and at least one seat driver — the Codex or
Claude Code CLI for CLI seats, or an OpenAI-compatible endpoint for
API/local seats.

```sh
npm install
npm run build
```

Configure and run (stdio transport):

```sh
export COUNCIL_PRINCIPAL=operator            # required: the host principal
export COUNCIL_HUMAN_PRINCIPALS=operator     # principals treated as human
node dist/mcp/server.js
```

Register it with your MCP client, for example:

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

Then create a meeting with `council.create_meeting` and run it with
`council.run_meeting`. The runner drives every configured seat through the
rounds and stops at `AWAITING_APPROVAL`, where a human calls
`council.approve`.

## Seats and drivers

A seat is defined by its **connection** (full format:
[docs/seat-definitions.md](./docs/seat-definitions.md)):

| Connection | Driver | Configuration |
| --- | --- | --- |
| `cli` | Codex / Claude Code CLI subprocess (seat `role`: `codex-cli` / `claude-code-cli`) | The CLI installed and signed in on the host |
| `api` | OpenAI-compatible chat-completions endpoint | `COUNCIL_API_BASE_URL`, `COUNCIL_API_MODEL`, `COUNCIL_API_KEY` (optional) |
| `local` | OpenAI-compatible local server (Ollama / LM Studio / vLLM) | `COUNCIL_LOCAL_BASE_URL`, `COUNCIL_LOCAL_MODEL`, `COUNCIL_LOCAL_API_KEY` (optional) |
| `web` | Manual handoff — answers are transcribed and attested by a participant | `council.transcribe_web_seat`, `council.submit_attest` |

An API or local kind becomes available only when its base URL and model
are both set; otherwise creating or running a meeting with such a seat
fails with `seat_kind_unavailable`. The API key is sent as a Bearer header
and is never logged or included in error messages. The shared execution
bounds `COUNCIL_EXECUTION_TIMEOUT_MS` and
`COUNCIL_EXECUTION_OUTPUT_LIMIT_BYTES` apply to all drivers.

Endpoint examples:

- OpenAI: `COUNCIL_API_BASE_URL=https://api.openai.com/v1`, `COUNCIL_API_MODEL=<model>`, `COUNCIL_API_KEY=<your key>`
- Ollama: `COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:11434/v1`, `COUNCIL_LOCAL_MODEL=<model>` (no key)
- LM Studio: `COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:1234/v1`, `COUNCIL_LOCAL_MODEL=<model>` (no key)
- vLLM: `COUNCIL_LOCAL_BASE_URL=http://127.0.0.1:8000/v1`, `COUNCIL_LOCAL_MODEL=<model>` (key only if your server requires one)

**Personas.** A seat can carry a persona package (a distilled perspective
profile) via `persona_id`. summit-mcp ships **no persona packages** — bring
your own and point `COUNCIL_PERSONAS_DIR` at them; the package format is
specified in [docs/seat-definitions.md](./docs/seat-definitions.md).
Persona seats contribute as non-voting perspective seats.

## Current limitation: the chair runs on a CLI

The built-in runner executes the **chair** steps — the gate decision and
the synthesis — through a CLI driver: Codex by default, or Claude Code
with `COUNCIL_CHAIR_DRIVER=claude`. Seats may all be API or local, but an
end-to-end automatic meeting still needs one of those CLIs on the host for
the chair. (The individual tools — `council.chair_gate`,
`council.synthesize`, and the rest — can also be driven step by step by
your own application without the runner.)

## Tools

`council.create_meeting`, `council.run_meeting`, `council.open_round`,
`council.submit_answer`, `council.submit_flash`,
`council.transcribe_web_seat`, `council.submit_attest`,
`council.get_state`, `council.get_packets`, `council.declare_absent`,
`council.waive_seat`, `council.chair_gate`, `council.synthesize`,
`council.approve`, `council.get_quota`, `council.confirm_share`,
`council.update_setup`, `council.post_message`.

## Configuration

| Variable | Meaning |
| --- | --- |
| `COUNCIL_PRINCIPAL` | Required. The principal the server acts as. |
| `COUNCIL_HOME` | Meeting store directory. Default: `~/.council-tool`. |
| `COUNCIL_HUMAN_PRINCIPALS` | Comma-separated principals treated as human participants. |
| `COUNCIL_CHAIR_DRIVER` | Chair driver: `codex` (default) or `claude`. |
| `COUNCIL_PERSONAS_DIR` | Persona package directory (default: `personas/` next to the package root). |
| `COUNCIL_API_*` / `COUNCIL_LOCAL_*` | OpenAI-compatible seat endpoints (see above). |
| `COUNCIL_EXECUTION_TIMEOUT_MS`, `COUNCIL_EXECUTION_OUTPUT_LIMIT_BYTES` | Per-execution bounds shared by all drivers. |

## Your accounts, your CLIs

summit-mcp is bring-your-own-subscription. It drives the official Codex
and Claude Code CLIs that **you** install, unmodified, on your own machine,
signed in with **your own** account through each CLI's own login flow. The
server never sees, stores, or transmits your credentials, embeds no API
keys, and bundles neither vendor's binary.

Your use of those CLIs remains governed by the vendors' own terms —
[OpenAI's Terms of Use](https://openai.com/policies/terms-of-use) for
Codex and [Anthropic's Consumer Terms](https://www.anthropic.com/legal/consumer-terms)
and [Claude Code legal notes](https://code.claude.com/docs/en/legal-and-compliance)
for Claude Code. Read them before automating seats: in particular,
Anthropic designates API-key authentication (its Commercial Terms) as the
developer path and restricts routing subscription-plan credentials on
behalf of others, so if you build a product or run seats for other people,
use API-key seats. Nothing here is endorsed by OpenAI or Anthropic.

## Development

```sh
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
