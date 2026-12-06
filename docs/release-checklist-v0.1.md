# Release checklist — v0.1.0

Stage 5 review (docs/implementation-plan.md), done on 2026-12-05 by a reviewer who did not build the code. Status on 2026-12-06: the repository is public at https://github.com/Andersoonalves/themegraft, CI is green, the packages are versioned 0.1.0 and ready to publish. Nothing is published to npm and no tag exists.

## How it was checked

Clean clone of branch `review/v0.1` into a temporary directory, Node 24.21.0, pnpm 10.34.9, macOS:

| Command                          | Exit | Result                                                               |
| -------------------------------- | ---- | -------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` | 0    | builds core and the Angular adapter on install (`prepare`)           |
| `pnpm lint`                      | 0    | ESLint and Prettier clean                                            |
| `pnpm typecheck`                 | 0    | all packages, apps and examples                                      |
| `pnpm test`                      | 0    | 12                                                                   | All checks pass in CI on Node 22 and 24 | pass | [CI run 47637510168](https://github.com/Andersoonalves/themegraft/actions/runs/47637510168): Verify (Node 22 and 24), E2E (Node 22 and 24), Angular 20, 21 and 22 jobs all green on `main`. The first run (47637308145) failed because the docs build did not depend on core; fixed by declaring the workspace dependency |
| `pnpm build`                     | 0    | core (tsup), Angular (ng-packagr), examples, playground, docs        |
| `pnpm e2e`                       | 0    | 17 Playwright tests (Chromium): vanilla, Angular, playground         |
| `pnpm check:repo`                | 0    | 12 required repo files present                                       |
| `pnpm smoke:pack`                | 0    | both tarballs install in a fresh npm project and work                |
| `actionlint .github/workflows/*` | 0    | workflows are valid                                                  |
| `pnpm changeset version` (dry)   | 0    | run in a throwaway clone: core and angular go to 0.1.0, nothing else |

Before the review fixes, the same clone on `main` (175fc7f) was also green on Node 24 (131 unit, 17 e2e). On Node 22.13 and 23.6 `pnpm install` failed with `ERR_PNPM_UNSUPPORTED_ENGINE` (tsup 9 needs Node ^22.18, @changesets/cli 3 needs ^22.11), while the root `engines` said `>=22`; fixed by stating the real range.

## Acceptance criteria (docs/roadmap.md)

| #   | Criterion                                           | Result      | Evidence                                                                                                                                                                                                        |
| --- | --------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Valid theme compiles to `--tg-*` for every token    | pass        | `compile.test.ts`: snapshot per official theme, "emits a --tg-\* variable for every token", per-mode blocks, determinism                                                                                        |
| 2   | Invalid themes rejected with path + message         | pass        | `validate.test.ts`: one case per code (`INVALID_TYPE`, `INVALID_VALUE`, `UNRESOLVED_REFERENCE`, `CIRCULAR_REFERENCE`, `MISSING_EXTENSION`, `UNSUPPORTED_CONTRACT`, `UNKNOWN_MODE`), bad color, missing metadata |
| 3   | `extends` + overrides resolve in order, determinism | pass        | `resolve.test.ts`: extends order (later wins), late-bound aliases, overrides last and through aliases, per-mode override, cycles, determinism                                                                   |
| 4   | Runtime API switches attributes without reload      | pass        | `runtime.test.ts` (happy-dom) + e2e "switches theme and mode without reloading the page" (window marker kept) on vanilla and Angular                                                                            |
| 5   | Choice persists across reload                       | pass        | e2e "keeps the choice after a reload" (both examples); pluggable storage in `runtime.test.ts` and the Angular service tests                                                                                     |
| 6   | System dark preference honored in `system` mode     | pass        | e2e "follows the system color scheme live" with `emulateMedia({ colorScheme: 'dark' })`                                                                                                                         |
| 7   | Scoped element shows another theme                  | pass        | e2e "a scoped element keeps its own theme": computed `--tg-color-primary` differs between scope and page                                                                                                        |
| 8   | No browser API at import or server render           | pass        | `ssr.test.ts` (`node` env, imports every entry, runtime with no env); Angular `server.test.ts` renders with `@angular/platform-server`, storage and matchMedia never touched                                    |
| 9   | Anti-flash snippet applies saved theme pre-paint    | pass (note) | e2e "the page content is parsed with the stored theme already set": `<html>` attributes captured by a MutationObserver when `<main>`/`<app-root>` is inserted. Not a screenshot test, same guarantee            |
| 10  | Vanilla example from plain HTML                     | pass        | `examples.spec.ts` against `examples/vanilla/dist` (static CSS + ESM runtime)                                                                                                                                   |
| 11  | Angular example with `provideThemeGraft` + service  | pass        | `examples.spec.ts` against `examples/angular/dist`; ng-packagr build exit 0 inside `pnpm build`                                                                                                                 |
| 12  | All checks pass in CI on Node 22 and 24             | partial     | Clean clone green on Node 24. Node 22 not run locally (only 22.12/22.13 installed, below the 22.18 that tsup 9 needs). No GitHub CI run exists yet (no remote). CI now runs e2e on 22 and 24 too                |
| 13  | Correct exports/types/`sideEffects`, tarball works  | pass        | `pnpm smoke:pack` (new): packs both packages, `npm install`s the tarballs in a fresh project, imports every core entry and `schema.json`, checks no `workspace:` range, types present, `sideEffects: false`     |
| 14  | Docs site builds; install guides work verbatim      | partial     | `vitepress build` exit 0 inside `pnpm build`; docs code is included from the e2e-tested examples. Not done: following the guides in a fresh project outside the repo (packages are not on npm yet)              |
| 15  | Governance files, templates, changesets config      | pass        | `pnpm check:repo` exit 0, also a CI step                                                                                                                                                                        |

## Other review points (plan stage 5, step 3)

- Contract vs themes: every required token present in the three official themes, strict validation passes, WCAG AA pairs pass (`themes.test.ts`).
- Error messages: readable, with code and dot path (examples in `validate.test.ts`).
- README and docs: no feature promised that does not exist; README says pre-alpha and not published; the Angular docs say only 22.x is tested. Composition and authoring examples in the docs were executed against the built core and give the documented result.
- Secrets: none found in tracked files.
- TODOs: none in tracked files.
- Dependency licenses (`pnpm licenses list`): runtime dependencies of the published packages are zod (MIT) and tslib (0BSD); Angular peers are MIT, rxjs Apache-2.0. Dev-only tools include MPL-2.0 (lightningcss) and CC-BY-4.0 (caniuse-lite data), which are not shipped. All compatible with MIT.
- Official themes: original names (Minimal, Enterprise, Midnight), no logos or brand names. The palette hex values are the Tailwind CSS default palette (MIT), which is a generic palette, not a brand identity. Fonts are referenced by name only (Inter, IBM Plex, JetBrains Mono, Space Grotesk; all OFL), nothing is bundled.

## Fixed during the review (branch `review/v0.1`)

1. Theme strings with an unclosed quote or `/*` passed validation and swallowed the rest of the generated stylesheet (checked in Chromium: the dark-mode block disappeared). Now `INVALID_VALUE`.
2. Two token paths mapping to the same CSS variable passed `validateTheme` but made `compileCss` throw a plain `Error`. Now an `INVALID_VALUE` issue.
3. `createRuntime` and `antiFlashSnippet` accepted any `defaultMode` and wrote it to `data-tg-mode`. Now they throw.
4. `@themegraft/angular` imported `@angular/common` without declaring it as a peer.
5. `@themegraft/angular` would have been published from the package root (sources, no `exports`); `publishConfig.directory: dist` packs the ng-packagr output and rewrites `workspace:*`.
6. Changesets 3 skips private packages, so a v0.1.0 changeset bumped nothing; versioning of private packages enabled, apps and examples ignored.
7. Root `engines` said `>=22`; the toolchain needs `^22.18 || ^24.11 || >=26`. Docs updated.
8. Missing packaging smoke test (plan 4c) added as `pnpm smoke:pack` and run in CI; CI e2e now on Node 22 and 24.
9. `ResolvedTheme.tokens` was documented in code as sorted by path; it is in source order.

## Open items that need the owner

- **Publishing**: ~~remove `private`, add `repository`, `homepage`, `bugs`, `keywords`, READMEs~~ done (all five packages are `0.1.0`, `pnpm smoke:pack` installs the five tarballs in a fresh project and runs the CLI and the MCP server). Still needs the owner: be logged in to npm (`npm whoami`) and say go. Release workflow stays manual and commented out (no npm token in the repository).
- ~~**Contacts**~~ Decided by the owner: no email. SECURITY.md uses GitHub's private "Report a vulnerability" (security advisories); CODE_OF_CONDUCT.md points to the maintainers in GOVERNANCE.md through GitHub. Both work once the repository is public; enable private vulnerability reporting in its settings.
- ~~**CI**~~ Done: green run linked in criterion 12 (private vulnerability reporting is enabled on the repository).
- **Docs smoke**: follow the vanilla and Angular guides in a fresh project after the first publish (criterion 14).
- ~~**Angular range**~~ Resolved: peers are `^20.0.0 || ^21.0.0 || ^22.0.0`. `pnpm test:angular-matrix` (and the `angular-matrix` CI job) runs typecheck, ng-packagr build and the unit tests against 20.3.x, 21.2.x and 22.3.x: all pass. Fixes needed for 20: extensionless relative imports in the adapter sources, and explicit zoneless change detection in the unit tests. The example app is built with 22 only.
- **Optional**: credit the Tailwind CSS palette in the theme docs; decide on `pnpm approve-builds` for `@parcel/watcher`, `lmdb`, `msgpackr-extract` (install warns, nothing breaks); pin GitHub Actions to commit SHAs.

## Release steps (only after the owner's go-ahead)

Done: `pnpm changeset version` (all five packages at 0.1.0, CHANGELOGs written), `pnpm pack` inspected, smoke test.

1. `npm login` (owner), then `npm whoami` must print the owner's account; the `@themegraft` scope must be owned by it.
2. From a clean `main` checkout: `pnpm install --frozen-lockfile && pnpm build`.
3. Publish in dependency order, from the repo root, one package at a time:

   ```sh
   pnpm --filter @themegraft/core publish --access public --no-git-checks
   pnpm --filter @themegraft/extract publish --access public --no-git-checks
   pnpm --filter @themegraft/angular publish --access public --no-git-checks
   pnpm --filter @themegraft/cli publish --access public --no-git-checks
   pnpm --filter @themegraft/mcp publish --access public --no-git-checks
   ```

   Add `--otp <code>` if the account uses two-factor authentication.

4. `git tag v0.1.0 && git push origin v0.1.0`, then create the GitHub release from the changelogs.
5. Follow the docs guides in a fresh project from npm (criterion 14) and update the "not on npm yet" notes in the README and `apps/docs/guide/getting-started.md`.
