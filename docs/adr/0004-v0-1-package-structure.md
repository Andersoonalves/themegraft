# ADR 0004 — v0.1 package structure: two packages

Status: Accepted (2026-12-05); package list amended by [ADR 0015](0015-theme-extraction.md), which adds `@themegraft/extract` and `@themegraft/cli`

## Context

The origin spec lists ~15 packages (core, schema, tokens, compiler, runtime, presets, layouts, cli, mcp, adapters…). Splitting early costs build config, versioning and cross-package churn for no user benefit.

## Decision

Publish only:

- `@themegraft/core` — schema, validate, resolve, compile, runtime, anti-flash snippet. Subpath exports: `.` (node-safe pure functions), `./runtime` (DOM), `./snippet`.
- `@themegraft/angular` — thin adapter.

Vanilla = using `@themegraft/core` directly (no `@themegraft/vanilla` yet). Themes live in `themes/` as plain JSON, consumed by the playground and docs; they become a package (`@themegraft/themes`) only when someone needs to install them.
`@themegraft/cli` and `@themegraft/mcp` arrive in v0.2; `@themegraft/react` in v0.3. Split core only when a real consumer needs a smaller piece (e.g., runtime-only for bundle size), keeping subpath exports stable.

## Alternatives

- Spec's full split now: premature.
- Single package including Angular: forces Angular peer deps on everyone.

## Consequences

- Fewer moving parts; one changeset line usually covers a change.
- Subpath exports must be kept clean so a later split is non-breaking.
