---
layout: home

hero:
  name: ThemeGraft
  text: Themes as data, switched with one attribute
  tagline: Describe a theme once as DTCG design tokens. ThemeGraft validates it, compiles it to plain CSS variables and switches theme and light/dark at runtime, without a reload and without touching your components.
  image:
    src: /hero.svg
    alt: Three app cards in different ThemeGraft themes, stacked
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

<script setup>
const themes = [
  { id: 'minimal', note: 'Graphite monochrome, Geist' },
  { id: 'enterprise', note: 'Slate and steel blue, IBM Plex, dense' },
  { id: 'midnight', note: 'Ink and aurora teal, dark-first' },
  { id: 'ember', note: 'Paper, terracotta, Fraunces serif' },
  { id: 'prism', note: 'Electric violet, rounded, springy' },
  { id: 'grove', note: 'Sage and forest green, calm' },
];
</script>

<section class="tg-showcase" aria-labelledby="tg-showcase-title">
  <h2 id="tg-showcase-title">Six official themes, one markup</h2>
  <p class="tg-showcase-lead">Every card below is the same HTML. Only <code>data-tg-theme</code> and <code>data-tg-mode</code> change: light on the left, dark on the right. All pass WCAG 2.2 AA on the contract's contrast pairs.</p>
  <div class="tg-grid">
    <article v-for="t in themes" :key="t.id" class="tg-card">
      <div v-for="mode in ['light', 'dark']" :key="mode" class="tg-half" :data-tg-theme="t.id" :data-tg-mode="mode">
        <p class="tg-name">{{ t.id }}</p>
        <p class="tg-kpi">$48,210 <span class="tg-delta">+12%</span></p>
        <div class="tg-bars" aria-hidden="true"><i style="--h: 40%"></i><i style="--h: 62%"></i><i style="--h: 48%"></i><i style="--h: 78%"></i><i style="--h: 92%"></i></div>
        <span class="tg-button">Upgrade</span>
      </div>
      <p class="tg-note">{{ t.note }}</p>
    </article>
  </div>
</section>

::: tip v0.1.0 is on npm
Install with `npm i @themegraft/core`; see [Getting started](/guide/getting-started). It is an early release: APIs may still change before 1.0, so pin the version.
:::
