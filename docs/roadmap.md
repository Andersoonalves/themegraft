# ThemeGraft — Roadmap

Phases are ordered by value and risk. Only v0.1 has binding acceptance criteria; later phases are intent and may change.

## v0.1 — Core + vanilla + Angular + playground

**Status (2026-12-07):** released as v0.1.0 (tag `v0.1.0`, five packages on npm). All 15 criteria pass: 12 (CI green on Node 22 and 24 and Angular 20, 21, 22) and 14 (guides followed in fresh projects against the published packages). See `docs/release-checklist-v0.1.md` in the repository.

### Scope

- Theme file format: DTCG 2025.10 + `$extensions["dev.themegraft"]` (ADR 0001).
- Validation (schema + references + cycles + type checks) with clear error messages.
- Compiler: theme JSON → CSS custom properties (`--tg-*`) (ADR 0002, 0003, 0011).
- Light/dark modes per theme; composition via `extends` and explicit overrides; scoping by element.
- Runtime: set theme/mode, scopes, system preference, persistence, no reload, anti-flash snippet (ADR 0009).
- Vanilla usage (plain HTML, no build tool required).
- `@themegraft/angular` for Angular 20+ (standalone provider, service, scope directive).
- Playground app showing 3 themes × light/dark in plain HTML and Angular.
- Docs: install guides, theme authoring guide, contract.
- Repo: monorepo, CI, contribution/governance docs, changesets.

### Out of v0.1

(The CLI and MCP server shipped in 0.1.0 with theme extraction; the integrations are merged but unreleased.) CLI, MCP, React, Vue, Svelte, Studio, Registry, Layout Engine, Angular Material/PrimeNG/Tailwind adapters, visual regression suite, Inspector, Migration Assistant.

### Acceptance criteria (verifiable)

Each item names the command or test that proves it.

| #   | Criterion                                                                                                                                                       | Proof                                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | A valid theme JSON compiles to CSS containing `--tg-*` variables for every token, per mode.                                                                     | `pnpm --filter @themegraft/core test` — compiler snapshot tests green                                           |
| 2   | Invalid themes are rejected with path + message: unknown type, unresolved reference, circular reference, bad color, missing required `dev.themegraft` metadata. | core validation tests green (one test per error class)                                                          |
| 3   | Composition: `extends` + overrides resolve in the documented order; result is deterministic.                                                                    | resolver tests incl. conflict cases green                                                                       |
| 4   | Runtime `setTheme`, `setMode`, `toggleMode`, `getTheme`, `getMode`, `applyScope`, `removeScope` change `data-tg-theme` / `data-tg-mode` with no reload.         | runtime unit tests (jsdom/happy-dom) + Playwright e2e on playground                                             |
| 5   | Choice persists across reload (localStorage default; pluggable storage).                                                                                        | Playwright e2e: set theme, reload, theme kept                                                                   |
| 6   | System dark preference is honored when mode is `system`.                                                                                                        | e2e with `colorScheme: 'dark'` emulation                                                                        |
| 7   | A scoped element shows a different theme than the page.                                                                                                         | e2e computed-style assertion on two elements                                                                    |
| 8   | No browser API is touched at import or at server render time.                                                                                                   | core + angular tests run in a `node` environment: import and `renderToString`-style init do not throw           |
| 9   | Anti-flash snippet applies saved theme before first paint (attributes set in `<head>`).                                                                         | e2e: attribute present at `DOMContentLoaded` before body paint; no wrong-theme frame in screenshot-on-load test |
| 10  | Vanilla example works from plain HTML with only the built CSS + ESM runtime.                                                                                    | e2e on `examples/vanilla`                                                                                       |
| 11  | Angular 20 example uses `provideThemeGraft()` + `ThemeGraftService`; theme switching works.                                                                     | e2e on `examples/angular` + `ng-packagr` build exit 0                                                           |
| 12  | Build, lint, typecheck, unit and e2e tests pass in CI on Node 22 and 24.                                                                                        | green CI run on a clean clone                                                                                   |
| 13  | Packages build with correct `exports`, types, and `sideEffects: false`; tarball install works in a fresh project.                                               | `pnpm pack` + install smoke test script                                                                         |
| 14  | Docs site builds; install guides for vanilla and Angular followed verbatim in a fresh project work.                                                             | `pnpm --filter docs build` exit 0 + manual smoke noted in release checklist                                     |
| 15  | Repo has LICENSE (MIT), README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue/PR templates, changesets config.                                                 | file existence check in CI                                                                                      |

## Direction after 0.1.0 (2026-12-07)

The product now has three rails on top of the v0.1 core. All three are merged on `main` and **unreleased**: nothing below is on npm yet (0.1.0 is the latest release).

1. **AI authoring rail** (ADR 0017): an assistant creates and edits themes through MCP tools and CLI commands that validate against the contract and repair WCAG AA contrast. Done, unreleased.
2. **End-user personalization** (ADR 0018): `themeFromColor`, the personalizer and `<tg-theme-picker>` (plus the Angular picker component) let the people using an app pick a theme, light/dark/system and a brand colour of their own. Done, unreleased.
3. **Library integrations** (ADR 0019): `@themegraft/tailwind`, `@themegraft/material` and `@themegraft/primeng` map each library's tokens to `--tg-*`. Done, unreleased; peer ranges list only the versions the tests cover (PrimeNG 22 and `@primeuix/themes` 3 are under the commercial PrimeUI License and are not supported).

**Layout switching** (presets that change structure, not only colour and type) is **deferred to a later phase**; it needs its own decision record before any code. React, Studio and the Registry stay on the unscheduled list.

## Theme extraction (ADR 0015, 0016) — done, published in 0.1.0

Owner request: given a website, a link or an image, generate the theme (a faithful copy, or the closest possible). Deterministic by default; AI vision only when a key is configured.

- Phase A (done, published in 0.1.0): `@themegraft/extract` (`extractFromUrl` with Playwright, `extractFromImage` with an own median-cut palette, WCAG AA contrast fixes, per-token source/confidence report, optional AI vision provider) and `@themegraft/cli` (`themegraft extract`, `validate`, `build`). Proof: `pnpm test` (heuristics, images, CLI) and `pnpm e2e` project `extract` (local fixture pages, visual palette comparison).
- Phase B (done, published in 0.1.0; ADR 0016): `@themegraft/mcp` (stdio, `themegraft-mcp`) with `list_themes`, `get_theme`, `validate_theme`, `build_css`, `extract_theme_from_url` (`--allow-network`, private addresses refused unless `--allow-private-network`) and `extract_theme_from_image` (path under `--root` or base64), read-only unless `--allow-write`; and the playground panel "Generate from image or website" (image read in the browser with `themeFromPixels`, URL through a dev/preview server middleware, CLI hint on the static build). Proof: `pnpm test` (MCP tools through the SDK in-memory transport) and `pnpm e2e` projects `playground` and `playground-server`.
- Limits stay documented in the guide "Generate a theme from a website or image".

## v0.2 — CLI + MCP (basic)

- Authoring rail for AI-made themes (ADR 0017) — done, not yet released: core `createTheme`/`patchTheme`/`authorTheme`/`checkContrast`/`standaloneTheme`/`diffThemes`; MCP `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt; CLI `themes` and `contrast`; `llms.txt` / `llms-full.txt` on the docs site. Proof: `pnpm test` (core authoring, every MCP tool through the SDK in-memory transport incl. read-only default and path traversal, CLI commands, llms generator).
- No LLM calls by default.
- Acceptance: tools covered by tests using the SDK in-memory transport; read-only by default; path traversal tests.

## v0.3 — React

- `@themegraft/react`: `ThemeGraftProvider`, `useTheme`, `useThemeMode`; SSR-safe.
- Example with Tailwind and one with shadcn/ui token mapping.
- Acceptance: same e2e suite as Angular, run against a React example.

## v0.4 — Integrations and layouts (exploratory)

- Optional mapping packages: Angular Material, PrimeNG, Tailwind. Done early (ADR 0019): `@themegraft/material`, `@themegraft/primeng`, `@themegraft/tailwind`, unreleased; proof: `pnpm e2e` projects `tailwind` and `libraries`.
- End-user personalization (ADR 0018), done early and unreleased; proof: `pnpm test` (core, Angular) and `pnpm e2e` project `playground`.
- Layout presets (classes/config only, no routing): deferred to a later phase.
- Streamable HTTP transport for MCP if a real need appears.

## Later (unscheduled)

Studio (visual editor), Theme Registry (Git-based first), Inspector (extract tokens from existing CSS), Migration Assistant, Vue/Svelte/Web Components adapters, Figma import, visual regression.

## Rules for changing the roadmap

- A phase is added or reordered by PR editing this file; rationale goes in the PR description.
- Scope moves out of a phase freely; scope moves in only with a matching cut.
