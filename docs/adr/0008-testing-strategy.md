# ADR 0008 — Testing: Vitest + Playwright

Status: Accepted (2026-12-05)

## Decision

- **Vitest** for unit tests in core (validation, resolve, compile, runtime with `happy-dom`) and for the Angular adapter's logic. A `node`-environment suite proves SSR safety (import + init without browser globals).
- **Playwright** for e2e on the playground and examples: switching, persistence, system preference emulation, scopes, no-flash check, running against built output.
- Compiler uses snapshot tests for CSS output; snapshots are reviewed in PRs.
- Visual regression screenshots are deferred (post-v0.1).
- Coverage is tracked but not gated on a number in v0.1; every error class and every runtime method has at least one test.
- Angular component/directive tests use Angular's TestBed through Vitest only if the setup stays simple; otherwise cover through e2e on `examples/angular`.

## Alternatives

Jest (slower, ESM friction), Cypress (heavier), Karma (deprecated).

## Consequences

Two test tools, both standard. CI runs unit first, then builds, then e2e.
