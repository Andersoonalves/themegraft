# Introduction

ThemeGraft is an open-source, framework-agnostic theme engine for web apps. You describe a theme once as design tokens, and an app can switch to it at runtime without rewriting a screen.

## Why

- Re-skinning an app usually means editing components, forking a template or locking into one UI library's theming system.
- Each ecosystem has its own theme format, so a theme made for one framework is useless in another.
- Multi-tenant apps (one brand per customer) and "pick a look" features get rebuilt from scratch every time.

ThemeGraft keeps the theme as **data** (a JSON file) and the integration as **plain CSS**. Your styles read `var(--tg-*)`; ThemeGraft decides the values. It never asks you to replace your components.

## How it works

```
theme.json (DTCG tokens + dev.themegraft metadata)
   │ validateTheme()   → errors with code, path and message
   ▼
resolveTheme()         → one concrete value per token and mode (aliases, extends, overrides)
   ▼
compileCss()           → [data-tg-theme="id"] { --tg-color-primary: …; color-scheme: light }
   ▼
static .css file       → loaded once, always present
   ▼
runtime / snippet      → sets data-tg-theme and data-tg-mode on <html> or on a scope element
```

The runtime never generates styles. It only toggles attributes and remembers the choice. The CSS works with zero JavaScript if you set the attributes yourself.

## What exists today (v0.1.0)

| Piece                                                                                                     | State                               |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Theme format, validation, composition, CSS compiler                                                       | in `@themegraft/core`               |
| Browser runtime (theme, mode, system preference, persistence, scopes)                                     | `@themegraft/core/runtime`          |
| Anti-flash inline snippet                                                                                 | `@themegraft/core/snippet`          |
| Angular 20–22 adapter (provider, signals service, `[tgScope]`)                                            | `@themegraft/angular`               |
| Official themes: `minimal`, `enterprise`, `midnight`, `ember`, `prism`, `grove` (light and dark, WCAG AA) | `themes/` in the repository         |
| Theme from a website or an image; CLI and MCP server                                                      | `@themegraft/extract`, `cli`, `mcp` |
| Examples: plain HTML and Angular; a [playground](./playground)                                            | `examples/`, `apps/playground`      |
| npm packages                                                                                              | **published, 0.1.0**                |

## What does not exist yet

These are **planned**, not shipped. See the [roadmap](/project/roadmap).

- A React adapter (v0.3). Vue, Svelte and Web Components adapters are unscheduled.
- A visual theme studio, a theme registry, mappings for Angular Material, PrimeNG or Tailwind.

## Limits to know

- Your app must read the variables (`var(--tg-color-primary)` and friends). ThemeGraft cannot restyle components that hard-code their colors.
- v0.1 supports a subset of DTCG types: `color`, `dimension`, `fontFamily`, `fontWeight`, `duration`, `cubicBezier`, `number`, `shadow` and `string`.
- Modes are `light` and `dark`. `system` is a runtime choice that follows the OS preference.
- Token names may change before 1.0; the [contract](./contract) says which ones apps can rely on.
