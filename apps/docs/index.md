---
layout: home

hero:
  name: ThemeGraft
  text: Themes as data, switched with one attribute
  tagline: Describe a theme once as DTCG design tokens. ThemeGraft validates it, compiles it to plain CSS variables and switches theme and light/dark at runtime, without a reload and without touching your components.
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Why ThemeGraft
      link: /guide/introduction
    - theme: alt
      text: Theme format
      link: /guide/theme-format

features:
  - title: Standard tokens
    details: Themes are W3C DTCG token files with a small dev.themegraft extension. Validation returns a code, a path and a readable message for every problem.
  - title: Plain CSS at runtime
    details: Your styles read var(--tg-*). Each theme compiles to static CSS; switching only sets data-tg-theme and data-tg-mode, so it works with any framework or none.
  - title: Light, dark, system and scopes
    details: Per-token mode values, system preference, persistence, an anti-flash snippet for the first paint, and per-element theme scopes.
  - title: Angular today, more later
    details: '@themegraft/angular wraps the core runtime in signals, a provider and a [tgScope] directive. React, CLI and MCP are on the roadmap, not shipped.'
---

::: warning Pre-alpha
ThemeGraft is not published to npm yet and its APIs may change. You can try it from a clone of the repository today; see [Getting started](/guide/getting-started).
:::
