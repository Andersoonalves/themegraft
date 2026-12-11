# ThemeGraft

A universal theme engine for web apps. Describe a theme once as [DTCG](https://www.designtokens.org/) design tokens, compile it to plain CSS custom properties, and switch themes and light/dark at runtime without reloading the page or rewriting your screens.

> **Status: v0.1.0, early release.** The five packages are on npm. APIs, package names and file formats may still change before 1.0, so pin the version if you use it in production.

```sh
npm i @themegraft/core                  # theme format, compiler, runtime
npm i @themegraft/angular               # Angular 20, 21 and 22 adapter
npx @themegraft/cli --help              # validate, build, extract a theme from a site or image
npx -y @themegraft/mcp                  # MCP server for AI assistants
npm i @themegraft/tailwind              # Tailwind CSS v4 utilities follow the theme (unreleased)
npm i @themegraft/material              # Angular Material M3 tokens follow the theme (unreleased)
npm i @themegraft/primeng               # PrimeNG preset that follows the theme (unreleased)
```

## Why

Theming is usually tied to one component library or one framework. ThemeGraft keeps the theme as data (a JSON file) and the integration as plain CSS: your styles read `var(--tg-*)`, and ThemeGraft swaps the values. No component takeover.

## What v0.1 includes

- Theme file format: DTCG tokens plus a small `dev.themegraft` extension, with validation and clear errors.
- Compiler from theme JSON to CSS variables (`--tg-*`), with light and dark modes.
- Small runtime: switch theme/mode without reload, scopes, system preference, persistence, anti-flash snippet.
- Plain HTML usage, and an Angular adapter for 20, 21 and 22 (`@themegraft/angular`).
- A playground app and install/authoring docs.

Not in v0.1: React, Vue, Svelte, visual studio, registry (the CLI and the MCP server arrived early with theme extraction). See the [roadmap](docs/roadmap.md).

## Let your users personalize

Drop `<tg-theme-picker>` (or `<themegraft-theme-picker />` in Angular) into your app and your users pick a theme, light/dark/system and a brand colour of their own. ThemeGraft generates a complete, WCAG AA theme from that one colour in the browser and remembers it. Guide: [Let users personalize the theme](apps/docs/guide/personalize.md).

![The theme picker](docs/screenshots/personalize-light.png)

## Change one part, keep the theme

Pick a theme, then change only its buttons, its sidebar or its density: nine customization axes (density, corners, typeface, buttons, fields, cards, sidebar, badges, tables) are attributes such as `data-tg-button="pill"` or `data-tg-nav="inverse"` on `<html>` or any element. They switch at runtime, persist (`runtime.setAxis('density', 'compact')`), work with every theme in light and dark, and show up in the picker under "Customize". Guide: [Customize parts without changing the theme](apps/docs/guide/customize-parts.md).

![Minimal with compact density, pill buttons, an inverse sidebar and elevated cards](docs/screenshots/axes-minimal-compact-inverse.png)

## Packages

| Package                | What it does                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `@themegraft/core`     | validate, resolve, compile to CSS, runtime, anti-flash snippet, `themeFromColor`, `<tg-theme-picker>` |
| `@themegraft/angular`  | `provideThemeGraft`, `ThemeGraftService` (signals), `tgScope`, theme picker                           |
| `@themegraft/extract`  | generate a theme from a website or an image (optional AI vision)                                      |
| `@themegraft/cli`      | `themegraft extract`, `validate`, `build`                                                             |
| `@themegraft/mcp`      | MCP server (stdio) for AI assistants: themes, validation, extraction                                  |
| `@themegraft/tailwind` | Tailwind CSS v4: `bg-primary`, `rounded-md`, `font-heading` read the theme                            |
| `@themegraft/material` | Angular Material (M3): `--mat-sys-*` system tokens from the theme                                     |
| `@themegraft/primeng`  | PrimeNG: a preset whose design tokens read the theme                                                  |

## Documentation

- [Vision](docs/vision.md) · [Roadmap](docs/roadmap.md) · [Architecture](docs/architecture.md)
- [Theme contract](docs/theme-contract.md) · [Decision records](docs/adr/README.md) · [Implementation plan](docs/implementation-plan.md)

## Development

Requires Node 22.18+ or 24.11+ (Node 23 is not supported) and pnpm 10.

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm exec playwright install chromium && pnpm e2e   # end-to-end tests on the examples
```

Examples: [`examples/vanilla`](examples/vanilla) (plain HTML + `@themegraft/core`), [`examples/angular`](examples/angular), [`examples/tailwind`](examples/tailwind) and [`examples/angular-libraries`](examples/angular-libraries) (Angular Material and PrimeNG).

### Playground and docs site (local only, nothing is hosted yet)

```sh
pnpm --filter playground dev           # playground: http://localhost:5173
pnpm --filter docs dev                 # docs site (VitePress): http://localhost:5173 (next free port if taken)
pnpm build                             # builds both: apps/playground/dist, apps/docs/.vitepress/dist
```

- [`apps/playground`](apps/playground): the live preview on the left (an app screen, every component, form control, chart, type level and colour token) and every control in a column on the right: themes, modes, brand colour, customization axes, a theme JSON editor with live validation and CSS download, and generate a theme from an image or a website ([screenshot](docs/screenshots/playground-generate.png), [phone](docs/screenshots/playground-mobile-controls.png)).
- [`apps/docs`](apps/docs): user guides (getting started, theme format, contract, composition, SSR) and the API reference.
- Screenshots: playground in [Minimal](docs/screenshots/playground-minimal-light.png), [Midnight dark](docs/screenshots/playground-midnight-dark.png), [Ember](docs/screenshots/playground-ember-light.png), [Prism dark](docs/screenshots/playground-prism-dark.png) (every theme and mode is in [`docs/screenshots`](docs/screenshots); regenerate with `node tooling/scripts/screenshots.mjs` after `pnpm build`) · [docs home](docs/screenshots/docs-home.png).

### Official themes

Six themes in [`themes/`](themes), each with light and dark, contract complete and WCAG 2.2 AA on the contract's contrast pairs:

| Theme        | Identity                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------- |
| `minimal`    | Graphite monochrome on warm paper-white, ink-black actions, hairline borders. Geist.          |
| `enterprise` | Slate and steel blue for dense, data-heavy products; compact type, tight radii. IBM Plex.     |
| `midnight`   | Dark-first blue-black ink lit by aurora teal; cool dawn light mode. Space Grotesk + Manrope.  |
| `ember`      | Warm editorial: paper ivory, terracotta, espresso. Fraunces serif + Instrument Sans.          |
| `prism`      | Vibrant: electric violet with a hot-pink spark, generous radii, springy motion. Plus Jakarta. |
| `grove`      | Calm and natural: sage neutrals, forest green, ochre accent. Bricolage Grotesque + DM Sans.   |

Fonts are open-license (SIL OFL 1.1) and always end in system fallbacks; see [the contract](docs/theme-contract.md#6-fonts-and-optional-tokens-of-the-official-themes).

See [CONTRIBUTING.md](CONTRIBUTING.md). Project governance: [GOVERNANCE.md](GOVERNANCE.md). Security reports: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © ThemeGraft contributors
