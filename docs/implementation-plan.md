# ThemeGraft — v0.1 Implementation Plan

For workers with no prior context. Read first: `docs/vision.md`, `docs/architecture.md`, `docs/theme-contract.md`, `docs/adr/*`, `docs/roadmap.md` (acceptance criteria). Language: English in all code and docs. Do not publish to npm or push to any remote. Commit locally with a pathspec, one commit per stage minimum.

Order: **Stage 1 monorepo/tooling → Stage 2 core → Stage 3 vanilla + Angular → Stage 4 playground + docs → Stage 5 review.** Stages 3 (vanilla vs Angular) and parts of 4 may run in parallel once stage 2 is done; stage 1 and 2 are sequential. Each stage ends with its "done" check and a commit.

Versions are to be confirmed against the registry at implementation time (`npm view <pkg> version`); do not guess. Targets: Node 22+, pnpm 10, TypeScript 5.6+, Angular 20+.

---

## Stage 1 — Monorepo and tooling

**Create**

- `package.json` (private, `packageManager: pnpm@10.x`, `engines.node >=22`; scripts: `build`, `test`, `lint`, `typecheck`, `e2e`, `format`, `changeset`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `examples/*`), `tsconfig.base.json` (strict, ES2022, `moduleResolution: bundler`, `noUncheckedIndexedAccess`), `.gitignore`, `.editorconfig`, `.prettierrc`, `eslint.config.js`, `.npmrc`, `.nvmrc` (22).
- `LICENSE` (MIT, "ThemeGraft contributors"), `README.md` (what/why/status/quickstart placeholder, link to docs), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant), `SECURITY.md`, `GOVERNANCE.md` (maintainer role, decision via ADR/PR, how to add maintainers), `CHANGELOG` managed by changesets.
- `.changeset/config.json` + `.changeset/README.md`.
- `.github/workflows/ci.yml` (jobs: install with frozen lockfile, lint, typecheck, unit, build, e2e; matrix Node 22/24), `.github/workflows/release.yml` (changesets action, **disabled/manual `workflow_dispatch` only**), `.github/ISSUE_TEMPLATE/{bug,feature}.yml`, `.github/pull_request_template.md`.
- `tooling/scripts/check-repo-files.mjs` (fails if any required governance file is missing — criterion 15).
- Empty package shells `packages/core`, `packages/angular` (package.json only, filled in later).
- `git init`, branch `main`, first commit.

**Commands**

```
pnpm install
pnpm lint && pnpm typecheck && pnpm build   # trivially green on empty shells
node tooling/scripts/check-repo-files.mjs
```

**Proof / done:** all three commands exit 0; `git log` has the initial commit; CI YAML passes `actionlint` if available (else note as unchecked).

---

## Stage 2 — Core (`@themegraft/core`)

**Create** (under `packages/core/`)

- `package.json` (name `@themegraft/core`, `type: module`, `sideEffects: false`, `exports` for `.`, `./runtime`, `./snippet`, `./schema.json`; `files: [dist]`), `tsup.config.ts` (entries `src/index.ts`, `src/runtime.ts`, `src/snippet.ts`; ESM + dts), `vitest.config.ts`.
- `src/constants.ts` — `PREFIX='tg'`, attribute names, storage keys (ADR 0002/0009).
- `src/schema.ts` — Zod schemas for DTCG subset (ADR 0001), `dev.themegraft` extension, required-token list from `docs/theme-contract.md`; `scripts/emit-json-schema.ts` writes `schema.json`.
- `src/validate.ts` — `validateTheme(input): {ok:true, theme} | {ok:false, errors:{code,path,message}[]}`; codes at minimum: `INVALID_TYPE`, `INVALID_VALUE`, `UNRESOLVED_REFERENCE`, `CIRCULAR_REFERENCE`, `MISSING_EXTENSION`, `UNSUPPORTED_CONTRACT`, `MISSING_REQUIRED_TOKEN` (warning at L0, error when `strict`), `UNKNOWN_MODE`.
- `src/resolve.ts` — `resolveTheme(theme, {extends registry, overrides}): ResolvedTheme` per ADR 0011 (merge, then alias resolution, per-mode maps).
- `src/compile.ts` — `compileCss(resolved, {minify?}): string` (ADR 0002/0011; stable ordering → deterministic output; value serializers for each supported `$type`).
- `src/runtime.ts` — `createRuntime({ env?, storage?, themes?, defaultTheme, defaultMode })` with `setTheme/getTheme/setMode/getMode/toggleMode/applyScope/removeScope/subscribe/destroy`; injected `env` (document, matchMedia, storage) so Node import is safe; `mode: 'light'|'dark'|'system'`; persists to storage; listens to `prefers-color-scheme` when `system`.
- `src/snippet.ts` — `export const antiFlashSnippet(options): string` (small inline script, ADR 0009).
- `src/index.ts` — public API (no DOM access).
- `themes/minimal.json`, `themes/enterprise.json`, `themes/midnight.json` — valid, L1 complete, with light+dark (create in this stage; used by tests).
- Tests (`*.test.ts` next to source): validation (one test per error code, valid theme passes), resolve (alias, cycle, extends order, override flows through alias, mode fallback), compile (snapshot per official theme, determinism: two runs identical), runtime (happy-dom: set/get, persistence with fake storage, system preference, scopes, destroy), SSR (`// @vitest-environment node`: import index/runtime/snippet, create runtime with no env → no throw, no-ops), snippet (executes in happy-dom and sets attributes from storage).

**Commands**

```
pnpm --filter @themegraft/core test
pnpm --filter @themegraft/core build
pnpm --filter @themegraft/core typecheck
```

**Proof / done:** tests pass (record count), build exit 0 and `dist` has `index.js`, `runtime.js`, `snippet.js`, `.d.ts`; `schema.json` emitted; criteria 1, 2, 3, 4 (unit), 6 (unit), 8 covered. Write TDD: failing test first for each module.

---

## Stage 3 — Vanilla example + Angular adapter

### 3a. Vanilla

**Create:** `examples/vanilla/index.html`, `examples/vanilla/main.js` (imports built `@themegraft/core/runtime`), script `tooling/scripts/build-theme-css.mjs` (compiles `themes/*.json` into `dist-themes/<id>.css` using core; also reusable by playground/Angular). Example demonstrates: theme `<select>`, mode toggle, a scoped card, the anti-flash snippet in `<head>`, a few components styled only with `var(--tg-*)`.
**Done:** open via Vite/static server; `examples/vanilla` e2e (Playwright) green: switch, reload-persist, system dark, scope, no-flash (criteria 4–7, 9, 10).

### 3b. Angular (`@themegraft/angular`)

**Create** (under `packages/angular/`): `package.json` (peer `@angular/core >=20`, dep `@themegraft/core` workspace), `ng-package.json`, `tsconfig.lib.json`, and

- `src/provide-themegraft.ts` — `provideThemeGraft({ themes, defaultTheme, defaultMode, storage })` using `provideAppInitializer`/`makeEnvironmentProviders`; creates the core runtime only in the browser (`isPlatformBrowser`/`DOCUMENT`), no-op on server.
- `src/themegraft.service.ts` — `ThemeGraftService` with signals `theme`, `mode`, methods `setTheme`, `setMode`, `toggleMode`; initial state read from `document.documentElement` attributes, never from storage during render (ADR 0009).
- `src/scope.directive.ts` — standalone `[tgScope]="themeId"` calling `applyScope/removeScope`.
- `src/public-api.ts`.
- Unit tests for service/provider (TestBed, or Vitest with minimal injector; if infeasible, rely on e2e and note it).
  Also `examples/angular/` — Angular 20+ standalone app (`ng new` equivalent, committed files only, no `node_modules`) using the provider, service, directive, theme CSS from the build script, and anti-flash snippet in `index.html`.

**Commands**

```
pnpm --filter @themegraft/angular build        # ng-packagr
pnpm --filter example-angular build
pnpm e2e                                      # includes angular example
```

**Done:** library build exit 0; example builds; Angular e2e mirrors vanilla e2e (criterion 11); a node-environment import test shows no browser access on server (criterion 8).

---

## Stage 4 — Playground and docs

### 4a. Playground (`apps/playground`)

Vite app (vanilla TS + HTML) showing 3 themes × light/dark, token table (from `getResolvedTokens`), sample dashboard markup (cards, table, form, buttons) styled only with `--tg-*`, theme JSON viewer, scoped section. It must work as a static build. Link to the Angular example from its README. Playwright config lives in `apps/playground/e2e`.
**Done:** `pnpm --filter playground build` exit 0; e2e green (criteria 4–7, 9).

### 4b. Docs (`apps/docs`, VitePress)

Pages: Getting started; Install — Vanilla; Install — Angular; Theme format (DTCG + extension, with example); Authoring a theme; Composition and overrides; Modes and system preference; SSR and anti-flash; API reference (core, angular); Contract (summary + link to `docs/theme-contract.md`); FAQ/Limits (honest scope: no React yet, app must read `var(--tg-*)`); Contributing link.
**Done:** `pnpm --filter docs build` exit 0; every code sample in install pages copy-pasted into a fresh scratch project works (note result in release checklist `docs/release-checklist-v0.1.md`, to be created here with criteria 12–15 checks).

### 4c. Packaging smoke test

`tooling/scripts/smoke-install.mjs`: `pnpm pack` both packages, install tarballs into a temp project, import and run `compileCss` on a theme. **Done:** exit 0 (criterion 13).

---

## Stage 5 — Review and wrap-up (different worker than the builders)

1. Walk the roadmap acceptance table (15 rows) and fill each with: command run, exit code, counts. Anything unproven stays marked unproven.
2. Run on a clean clone: `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`.
3. Review: contract vs themes (every required token present), error messages readable, README accurate (no overpromising per `docs/vision.md`), no secrets, no leftover TODOs without issue, licenses of dependencies compatible with MIT.
4. Update `docs/roadmap.md` status, add `docs/release-checklist-v0.1.md` results, create changeset for v0.1.0 (`@themegraft/core`, `@themegraft/angular`). **Do not publish or tag.** Publishing and GitHub creation need the owner's explicit go-ahead and the finished name verification (`docs/01-verificacao-nome.md`).

---

## Rules for all workers

- Read before edit; smallest change that meets the stage; follow ADRs. If an ADR looks wrong, write a new ADR proposal instead of silently deviating.
- Verify with fresh command output before saying "done"; paste exit codes and counts in the handoff.
- Commit with explicit pathspecs; do not touch `docs/00-conversa-origem.md`.
- No dependency without justification; check current version and license first.
