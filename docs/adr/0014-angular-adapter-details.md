# ADR 0014 — Angular adapter and examples: details

Status: Accepted (2026-12-06)

## Context

Stage 3 builds `@themegraft/angular` and two examples. ADR 0009 sets the SSR rules; the plan names the API but leaves wiring open.

## Decision

1. **Public API.** `provideThemeGraft(config)`, `ThemeGraftService` (signals `theme`, `mode`, `resolvedMode`; `themes`; `setTheme`, `setMode`, `toggleMode`, `applyScope`, `removeScope`), `ThemeGraftScopeDirective` (`[tgScope]`, optional `[tgScopeMode]`), `THEMEGRAFT_CONFIG`, `ThemeGraftConfig`. All logic stays in core: the service wraps `createRuntime` and mirrors its state into a signal through `subscribe`.
2. **Start-up.** `provideThemeGraft` registers an app initializer that instantiates the service, so the runtime is live before the first render. It reads storage once there, never during render. Initial signal values come from the runtime, which equals the attributes the anti-flash snippet set when the snippet is present.
3. **Server.** On any non-browser platform the service creates the runtime with an empty env **and `storage: null`** (even if a storage was configured): state is in memory only; no document, `localStorage` or `matchMedia` is read. `tgScope` still sets its own attributes, so scoped markup is server-rendered; the page-level `<html>` attributes are left to the snippet. Hydration of text bound to `theme()` may differ from the server default when the user stored another choice; use a cookie-based server render if that matters (future work).
4. **Peer range.** `@angular/core >=20`; the library is built with the current Angular (22.x) in partial-compilation mode, which Angular 20+ can link. Only 22.x is exercised in CI; older majors are untested.
5. **Packaging.** ng-packagr builds `packages/angular` to `dist/`; the source `package.json` points `module`/`typings` at `dist/` so workspace consumers resolve the built output. The package stays `private` until the owner approves publishing.
6. **Anti-flash in examples.** Vanilla injects the snippet inline through a small Vite plugin; Angular loads the generated `themegraft/snippet.js` as a blocking `<script>` in `<head>` (the Angular builder has no HTML hook). Both are generated from `antiFlashSnippet` by `tooling/scripts/build-theme-css.mjs`, with the same options as the runtime config.
7. **e2e.** One Playwright spec (`e2e/examples.spec.ts`) runs against the built output of both examples, so they stay behaviourally identical. Chromium only.
8. **Angular unit tests** run in Vitest with JIT TestBed (happy-dom); a Node-environment test renders a real app through `@angular/platform-server`.

## Alternatives

- `@analogjs/vite-plugin-angular` for AOT-like unit tests: another dependency; JIT is enough for a service and a directive.
- Reading initial state from `document.documentElement` attributes in the service: duplicates what the runtime already derives from the same sources.

## Consequences

Apps must repeat the same options in the snippet and in `provideThemeGraft` (documented). Raising the tested Angular range needs a CI matrix entry.
