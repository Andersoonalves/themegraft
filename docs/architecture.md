# ThemeGraft — Architecture

## Layers

```
 Apps/examples (playground, docs, examples/*)
        │ use
 Adapters  (@themegraft/angular; later react, vue…)   ← thin; no theme logic
        │ call
 Core      (@themegraft/core)                          ← no framework knowledge
   ├─ schema     types + validation (Zod)
   ├─ resolve    references, extends, modes, overrides
   ├─ compile    resolved tokens → CSS text
   └─ runtime    attribute switching, scopes, persistence (browser-only entry)
        │ reads
 Themes    (themes/*.json — plain DTCG files)
```

After v0.1: `@themegraft/extract` builds a theme from a web page or an image and `@themegraft/cli` exposes it with `validate` and `build` (ADR 0015); `@themegraft/mcp` (v0.2) will call the same functions; Studio and Registry sit on top.

Rule: **anything that decides what a theme means lives in core.** Adapters, CLI and MCP only call it.

## v0.1 packages

| Package               | Purpose                                                                     | Notes                                                                                                                                                                                                         |
| --------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@themegraft/core`    | schema, validate, resolve, compile, runtime, anti-flash snippet             | ESM only. Subpath exports: `.` (pure, node-safe), `./runtime` (browser DOM), `./snippet` (inline script string). Vanilla usage = this package; there is no separate `@themegraft/vanilla` in v0.1 (ADR 0004). |
| `@themegraft/angular` | `provideThemeGraft()`, `ThemeGraftService` (signals), `[tgScope]` directive | Built with ng-packagr. Peer: Angular ≥ 20.                                                                                                                                                                    |

Private (not published): `apps/playground`, `apps/docs`, `examples/*`, `themes` content (published later as a package if useful).

## Data flow

```
theme.json (DTCG + dev.themegraft extension)
   │ validate()    → errors: path, code, message
   ▼
resolve()          → flat map  tokenPath → { light, dark? } concrete values
   │   - follow {aliases}, detect cycles / unresolved
   │   - apply extends (left→right), then explicit overrides
   ▼
compile()          → CSS text
   │   [data-tg-theme="id"] { --tg-color-primary: …; color-scheme: light }
   │   [data-tg-theme="id"][data-tg-mode="dark"] { … }
   ▼
build output: one .css per theme (or bundle) shipped as static CSS
   ▼
runtime: sets data-tg-theme / data-tg-mode on <html> or a scope element;
         persists choice; follows prefers-color-scheme when mode = "system"
```

The runtime never generates styles. It only toggles attributes (and optionally loads another theme's CSS file). That keeps it tiny and makes SSR/FOUC handling simple (ADR 0009).

## Monorepo layout

```
themegraft/
├── apps/
│   ├── playground/        # demo app (Vite, vanilla + Angular entries)
│   └── docs/              # VitePress site
├── packages/
│   ├── core/              # @themegraft/core
│   ├── angular/           # @themegraft/angular
│   ├── extract/           # @themegraft/extract (theme from a URL or an image, ADR 0015)
│   └── cli/               # @themegraft/cli (the `themegraft` command)
├── themes/                # official themes as DTCG .json (minimal, enterprise, midnight)
├── examples/
│   ├── vanilla/           # plain HTML + built CSS
│   └── angular/           # Angular 20 standalone app
├── docs/                  # project docs (vision, roadmap, ADRs, contract) — markdown, not the site
├── tooling/               # shared tsconfig, eslint, scripts (smoke-install, check-repo-files)
├── .changeset/
├── .github/               # workflows, issue/PR templates
├── package.json  pnpm-workspace.yaml  tsconfig.base.json
└── LICENSE  README.md  CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md  GOVERNANCE.md
```

Reserved for later: `packages/mcp`, `packages/react`, `apps/studio`, `apps/registry`.

`docs/` (project documents, read on GitHub) is separate from `apps/docs` (the published VitePress site that pulls guides and may link to `docs/`).

## Conventions

- TypeScript strict, ESM only, `"type": "module"`, `sideEffects: false` (except the explicit runtime auto-init, which does not exist in v0.1).
- No default exports. Public API listed in each package's `src/index.ts`; anything else is internal.
- Pure functions in core; I/O (files, DOM, storage) only at edges (`runtime`, CLI later).
- Errors are values for validation (`{ok:false, errors[]}`), exceptions only for programmer errors.
- Naming: tokens `camelCase` segments; CSS variables kebab-case with `--tg-` prefix (ADR 0002).
- Tests next to source (`*.test.ts`); e2e in `apps/playground/e2e`.
- Conventional-style commit subjects; changesets for every user-visible change.
- English everywhere in code and docs.
- Dependencies: justify each in the PR; core aims for ≤ 1 runtime dependency (Zod) and runtime entry with zero.
