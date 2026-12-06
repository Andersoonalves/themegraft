# ThemeGraft — Vision

## One-line

ThemeGraft is an open-source, framework-agnostic theme engine for web apps: you describe a theme once as design tokens, and any app can switch to it at runtime without rewriting a single screen.

## Problem

- Re-skinning a dashboard or SaaS app usually means editing components, forking a template, or locking into one UI library's theming (Angular Material Sass, PrimeNG presets, daisyUI plugin, etc.).
- Each ecosystem has its own theme format. A theme made for one framework is useless in another.
- Multi-tenant apps (one brand per customer) and "user picks a look" features are rebuilt from scratch every time.
- AI agents can edit CSS, but there is no small, validated, machine-friendly theme format that they can read, write and check safely.

## Who it is for

1. **App developers** (Angular first, React next, plain HTML always) who want themes, dark mode and per-tenant branding without touching components.
2. **Theme authors / designers** who want to ship a theme as a single JSON file usable in any framework.
3. **AI agents and the people driving them** (from v0.2, through MCP) who need deterministic tools to inspect, validate and generate themes.

## Principles

1. **Tokens are the source of truth.** JSON (W3C DTCG format), not CSS, not Sass.
2. **CSS custom properties are the runtime.** Switching a theme changes an attribute; the browser does the rest.
3. **Core knows no framework.** Adapters are thin wrappers.
4. **No component takeover.** ThemeGraft never asks you to replace your components. Your CSS reads `var(--tg-*)`; that is the whole integration.
5. **Static first, runtime optional.** The compiled CSS works with zero JavaScript; the runtime only toggles attributes and persists the choice.
6. **Deterministic and documented.** Same input, same CSS. Override precedence is written down and tested.
7. **Reuse standards.** DTCG for tokens, CSS variables for runtime, MCP for agents. Do not reinvent.
8. **Small and local.** No account, no server, no paid service needed to use any part.
9. **Honest scope.** Ship small versions that work; label everything else as planned.
10. **Accessible by default.** Official themes meet WCAG 2.2 AA contrast; the validator can check it.

## What ThemeGraft is NOT

- Not a component library and not a dashboard template.
- Not tied to Tailwind, Angular Material, or any UI kit (optional integrations later).
- Not a layout/routing system (layout presets are a later phase and never own navigation).
- Not a hosted service. A registry/catalog may come later; local use never depends on it.
- Not an AI product. MCP tools are deterministic operations; LLM generation, if ever added, stays outside the core.

## Honest promise

What v0.1 delivers:

- A documented theme file format, a validator, a compiler that emits CSS variables.
- Runtime theme and light/dark switching without reload, scoped themes, persisted choice.
- Works in plain HTML and in Angular 20+ apps whose styles use `var(--tg-*)`.
- A small playground and install docs.

What v0.1 does **not** promise:

- It will not restyle an app whose CSS has hard-coded colors. The app (or a future migration tool) must read tokens.
- No React, Vue, Svelte yet. No visual editor, registry, layout engine, or MCP yet.
- No automatic Angular Material / PrimeNG / Tailwind mapping yet.
- SSR is supported by design (no browser APIs at render, anti-flash script), but verified in v0.1 only to the extent listed in the roadmap acceptance criteria.

## Naming

Working name: **ThemeGraft**, npm scope `@themegraft/*`. Availability on npm / GitHub / domain is being verified separately (see `docs/01-verificacao-nome.md`). The name may change before the first public release; scope names in code are kept in one place to make a rename cheap.

## Licensing and language

MIT for all code and official themes. Code, docs, README, issues and PRs are in English. Third-party themes keep their own license (declared in the theme file).
