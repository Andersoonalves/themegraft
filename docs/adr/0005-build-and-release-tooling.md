# ADR 0005 — Build and release: pnpm workspaces, tsup, ng-packagr, Changesets

Status: Accepted (2026-12-05)

## Context

Need reproducible builds, correct ESM + types output, Angular partial-Ivy packaging, and a simple release flow.

## Decision

- pnpm workspaces for the monorepo. No Turborepo in v0.1 (use `pnpm -r` with topological order); add it when build/test time justifies caching.
- `tsup` builds `@themegraft/core` (ESM + `.d.ts`, multiple entries).
- `ng-packagr` builds `@themegraft/angular` (required for Angular package format).
- Changesets for versioning, changelogs and npm publish; GitHub Actions workflow prepared but publishing disabled until the owner says so (project stays local for now).
- Vite builds the playground; VitePress builds the docs.
- Lint: ESLint + Prettier; typecheck: `tsc --noEmit` per package.

## Alternatives

- Turborepo now: extra tool with little payoff at 2 packages.
- unbuild/rollup: more config than tsup for the same result.
- semantic-release: commit-message driven; less reviewable than changesets.

## Consequences

- Two build tools (tsup, ng-packagr) is the unavoidable cost of Angular.
- Release is a manual-gated PR ("Version Packages") — fits a small team.
