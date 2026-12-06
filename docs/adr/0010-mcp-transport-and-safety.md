# ADR 0010 — MCP (v0.2): stdio transport, deterministic, read-only by default

Status: Accepted (2026-12-05) — for implementation in v0.2. Amended by [ADR 0016](0016-mcp-and-playground-extraction.md): the server ships earlier with a smaller tool set, `--root` instead of `--themes-dir`, and opt-in network access for extraction.

## Context

MCP is a differentiator but must not hide theme logic or require paid services.

## Decision

- `@themegraft/mcp` uses the official TypeScript MCP SDK with the **stdio** transport first (works with Claude Code, Cursor, etc. via `npx @themegraft/mcp`). Streamable HTTP is deferred until a hosted use case exists.
- Every tool is a thin wrapper over `@themegraft/core` functions. No LLM calls, no API keys, no network access. `generate_theme_from_prompt` is **not** implemented (the calling agent is the LLM; it composes tools like `create_theme`, `validate_theme`).
- Default read-only. Write tools (`create_theme`, `update_tokens`) require `--allow-write` and operate only inside an allowed root directory (`--themes-dir`), rejecting path traversal and symlink escapes. Size/complexity limits on theme files. Destructive tools (delete) are not in v0.2.
- v0.2 tool set: `list_themes`, `get_theme`, `validate_theme`, `generate_theme_css`, `compare_themes`, `compose_theme`, `get_tokens`, `create_theme`, `update_tokens`, `check_contrast`. Resources: theme schema, contract doc, theme list.

## Alternatives

HTTP first (needs auth and hosting), MCP calling an LLM itself (cost, keys, nondeterminism).

## Consequences

Tests can run the server via the SDK in-memory transport. Safety rules are testable (read-only refusal, path escape).
