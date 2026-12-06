# ADR 0006 — Minimum supported versions

Status: Accepted (2026-12-05)

## Decision

- **Node:** ≥ 22 (development and CLI/MCP). CI matrix: 22 and 24. pnpm 10.
- **Angular:** ≥ 20 (standalone, signals, `provideXxx` APIs). Example app uses the latest 20.x/21.x available at implementation time.
- **TypeScript:** ≥ 5.6, strict.
- **Browsers:** evergreen — last 2 versions of Chrome, Edge, Firefox, Safari (≥ 16.4) — i.e. anything with CSS custom properties, `color-scheme`, `matchMedia`. No IE/legacy support. No polyfills.
- **Package format:** ESM only, `"type":"module"`, ES2022 target.

## Context and alternatives

Older Angular (<20) lacks the APIs the adapter wants; supporting it multiplies test matrix. Dual CJS/ESM was rejected: all targets (Vite, Angular CLI, Node ≥22 `require(esm)`) consume ESM.

## Consequences

- Simple build and tests. Teams on older stacks can use `@themegraft/core` directly (it has no framework dependency).
- Versions are re-checked at each minor release; raising a minimum is a documented breaking change.
