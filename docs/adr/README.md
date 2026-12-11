# Architecture Decision Records

One short file per decision: context, decision, alternatives, consequences. Status values: Proposed, Accepted, Superseded by NNNN. To change a decision, add a new ADR that supersedes the old one; do not rewrite history.

| #                                              | Title                                                        | Status                    |
| ---------------------------------------------- | ------------------------------------------------------------ | ------------------------- |
| [0001](0001-token-format-dtcg.md)              | Token format: DTCG 2025.10 + `$extensions["dev.themegraft"]` | Accepted                  |
| [0002](0002-naming-tg-prefix.md)               | Naming: `--tg-*`, `data-tg-theme`, `data-tg-mode`            | Accepted                  |
| [0003](0003-own-thin-compiler.md)              | Own thin compiler instead of Style Dictionary                | Accepted                  |
| [0004](0004-v0-1-package-structure.md)         | v0.1 packages: `core` + `angular` only                       | Accepted                  |
| [0005](0005-build-and-release-tooling.md)      | pnpm, tsup, ng-packagr, Changesets (no Turborepo yet)        | Accepted                  |
| [0006](0006-minimum-versions.md)               | Node ≥22, Angular ≥20, evergreen browsers, ESM only          | Accepted                  |
| [0007](0007-docs-vitepress.md)                 | Docs with VitePress                                          | Accepted                  |
| [0008](0008-testing-strategy.md)               | Vitest + Playwright                                          | Accepted                  |
| [0009](0009-ssr-and-anti-fouc.md)              | Static CSS + attribute switching + inline anti-flash snippet | Accepted                  |
| [0010](0010-mcp-transport-and-safety.md)       | MCP: stdio, deterministic, read-only by default (v0.2)       | Accepted, amended by 0016 |
| [0011](0011-modes-composition-css-output.md)   | Modes, composition precedence, CSS output model              | Accepted                  |
| [0012](0012-rename-to-themegraft.md)           | Project renamed OpenTheme → ThemeGraft                       | Accepted                  |
| [0013](0013-core-v0-1-details.md)              | Core v0.1: value shorthands, layer merge, default-mode block | Accepted                  |
| [0014](0014-angular-adapter-details.md)        | Angular adapter and examples: details                        | Accepted                  |
| [0015](0015-theme-extraction.md)               | Theme extraction from a URL or an image (`extract`, `cli`)   | Accepted                  |
| [0016](0016-mcp-and-playground-extraction.md)  | MCP server and playground panel for extraction               | Accepted, amended by 0017 |
| [0017](0017-ai-authoring-rail.md)              | Authoring tools: ThemeGraft as the rail for AI-made themes   | Accepted                  |
| [0018](0018-end-user-personalization.md)       | End-user personalization: `themeFromColor`, theme picker     | Accepted                  |
| [0019](0019-component-library-integrations.md) | Tailwind CSS, Angular Material and PrimeNG integrations      | Accepted                  |
| [0020](0020-theme-personality-tokens.md)       | Theme personality: typography, density and component tokens  | Accepted                  |
| [0021](0021-customization-axes.md)             | Customization axes: change one part without changing a theme | Accepted                  |
| [0022](0022-accessibility-and-style-axes.md)   | Accessibility and style axes: text size, contrast, motion    | Accepted                  |
| [0023](0023-settings-share-sync-history.md)    | Settings: share codes, sync, preview, history, tenant themes | Accepted                  |
| [0024](0024-colour-generator-charts-vision.md) | Colour: generator options, charts, colour vision, sidebar    | Accepted                  |
| [0025](0025-complete-theme-picker.md)          | The complete theme picker: i18n, groups, share, looks        | Accepted                  |
| [0026](0026-usable-picker.md)                  | A picker people can use: looks, switches and pictures        | Accepted                  |
