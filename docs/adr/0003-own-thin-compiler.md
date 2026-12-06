# ADR 0003 — Own thin compiler, not Style Dictionary (in v0.1)

Status: Accepted (2026-12-05)

## Context

Style Dictionary (SD) is the standard token transformer and supports DTCG. But we also need the same logic in the browser/Node runtime, in the future MCP server, and for mode/extends/scope semantics specific to ThemeGraft.

## Decision

Write a small resolver + CSS compiler in `@themegraft/core` (pure TypeScript, ~hundreds of lines): alias resolution, cycle detection, `extends`, mode overrides, CSS emission. Do not depend on SD in v0.1. Keep the intermediate "resolved token map" a public, documented shape so an SD export (or any other target: SCSS, JS, Tailwind preset) can be added later as an output, not as the engine.

## Alternatives

- Style Dictionary as engine: heavy dependency, Node-only, extra config; our mode/extends logic would live in custom transforms anyway.
- Hybrid (SD for CLI build, own for runtime): two code paths that can disagree.

## Consequences

- We own correctness and tests of alias/cycle/extends logic.
- Reuse happens at the format level (DTCG), so SD users can still consume our themes.
- Revisit if the compiler grows past a few outputs.
