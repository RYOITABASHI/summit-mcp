# Seat definitions

A **seat** is one participant in a meeting. Seats are defined when a meeting
is created (`council.create_meeting`) or adjusted while the meeting is still
in `CREATED` (`council.update_setup`). This document describes the seat
definition format and how persona packages are loaded.

## Seat fields

| Field | Type | Notes |
| --- | --- | --- |
| `seat_id` | string | Required. Must match `[A-Za-z0-9_-]+`, be unique in the meeting, and not be `"chair"` or `"human"` (reserved). |
| `principal` | string | Required. The authenticated identity that holds the seat. |
| `connection` | string | Required. One of `"cli"`, `"api"`, `"web"`, `"local"` (see below). |
| `seat_class` | string | Optional: `"real"`, `"perspective"`, or `"critic"`. Defaults to `"perspective"` when `persona_id` is set, otherwise `"real"`. Perspective and critic seats do not vote. |
| `persona_id` | string | Optional. References a persona package (see below). |
| `role` | string | Optional. For CLI seats driven by the built-in runner: `"codex-cli"` or `"claude-code-cli"`. |
| `driver_principals` | string[] | Optional. Principals allowed to drive the seat (fetch its input, submit on its behalf). |
| `shared_materials` | string[] | Optional. References to materials shared with the whole meeting. |
| `seat_specific_materials` | `{ id: string }[]` | Optional. Materials visible only to this seat (and oversight roles), governed by `sharing_policy`. |
| `sharing_policy` | string or object | Optional: `"share_with_confirmation"` (default), `"share_freely"`, `"no_share"`, or `{ "kind": "share_with_seat", "seat_ids": ["..."] }`. Controls whether the chair may cite the seat's private materials in the synthesis. |
| `tool_access` | string | Optional: `"none"`, `"readonly_sandbox"`, or `"full"`. |
| `optional` | boolean | Optional. Optional seats do not block a round barrier. |
| `flash` | boolean | Optional. Enables the seat for the flash lane (early, explicitly provisional takes). |
| `quota` | integer | Optional. Accepted submissions per meeting. Defaults and limits depend on the connection: web seats default 4, max 6; CLI, API, and local seats default 10, max 20. |

## Connections

- `"cli"` — the seat is a local CLI agent. The built-in runner executes the
  Codex or Claude Code CLI (per `role`) as a subprocess and submits its
  output. An Antigravity (`agy`) preset is also included in the driver layer.
- `"api"` — the seat is a cloud API behind an OpenAI-compatible
  chat-completions endpoint. The built-in runner executes it automatically
  when the `COUNCIL_API_*` variables are configured on the host.
- `"local"` — the seat is a local model server (Ollama, LM Studio, vLLM, …)
  exposing an OpenAI-compatible endpoint. Executed automatically when the
  `COUNCIL_LOCAL_*` variables are configured.
- `"web"` — the seat is a web chat AI handed off manually. It has no
  automatic driver by design: a human or agent transcribes its answer with
  `council.transcribe_web_seat`, and the transcription is confirmed with
  `council.submit_attest`. Until attested, a web seat's answer is treated as
  unverified.

## Persona packages

A seat can carry a **persona**: a perspective profile (for example a
distilled expert viewpoint) loaded from a package directory. summit-mcp
ships **no** persona packages; you bring your own.

The server loads packages at startup from the directory named by the
`COUNCIL_PERSONAS_DIR` environment variable, or from a `personas/`
directory next to the package root when the variable is unset. A missing
directory or manifest is not an error — the registry simply starts empty.

Layout:

```
<personas-dir>/
  manifest.json
  <persona-id>/
    FIDELITY.md
    SKILL.md
    references/
      casebook.md
      voice.md
```

`manifest.json` is a JSON array with one object per persona:

```json
[
  {
    "id": "sample-analyst",
    "name": "Sample Analyst",
    "description": "What this perspective is for.",
    "tags": ["strategy"],
    "blind_spot": "What this perspective tends to miss.",
    "verification_note": "How this package was checked."
  }
]
```

Rules enforced by the loader:

- `id` must match `^[a-z0-9][a-z0-9_-]*$` and be unique in the manifest.
- `name`, `description`, `blind_spot`, and `verification_note` must be
  non-empty strings; `tags` must be an array of non-empty strings.
- All four package files (`FIDELITY.md`, `SKILL.md`,
  `references/casebook.md`, `references/voice.md`) must exist and be
  non-empty.
- A package that fails validation is skipped and logged; the remaining
  packages still load.

A seat references a package with `persona_id`. Referencing an unknown
`persona_id` at meeting creation is rejected. Persona seats are
perspective seats: they contribute in the dedicated perspective round (P),
their input is excluded from the chair's synthesis materials, and they do
not vote.
