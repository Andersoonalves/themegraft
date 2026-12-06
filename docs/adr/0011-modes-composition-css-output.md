# ADR 0011 — Modes, composition and CSS output model

Status: Accepted (2026-12-05)

## Context

Need light/dark, theme composition, scoping and deterministic precedence, with minimal CSS and no JS style generation.

## Decision

**Output.** One CSS block per theme and mode:

```css
[data-tg-theme='minimal'] {
  --tg-…: …;
  color-scheme: light;
}
[data-tg-theme='minimal'][data-tg-mode='dark'] {
  /* only tokens that differ */
  color-scheme: dark;
}
```

Same selectors work on `<html>` and on any nested element (scope). Inheritance of custom properties gives scoping for free; a scope element sets its own `data-tg-theme` and must restate nothing else. Theme and mode attributes may live on different elements; to keep it simple the compiled dark block is `[data-tg-theme="x"][data-tg-mode="dark"]` and the runtime always writes both attributes on the same element.

**Mode values.** Per-token `$extensions["dev.themegraft"].mode.<name>`; a token with no value for a mode uses its base `$value`. Modes in v0.1: `light`, `dark`. `system` is a runtime choice that resolves to one of them via `prefers-color-scheme`.

**Composition precedence** (low → high), deterministic:

1. theme(s) in `extends`, in listed order (later wins);
2. the theme's own tokens;
3. explicit overrides passed to `resolve({ overrides })` (user/tenant), applied per mode if given as `{ light:…, dark:… }`.
   Aliases are resolved **after** merging, so an override of `color.blue.600` flows into `color.primary`. Mode overrides are merged after base values within the same layer.

**Not in v0.1:** per-component presets layer and layout layer from the origin spec.

## Alternatives

Class-based or media-query-only dark mode (no explicit user choice); JS-injected `<style>` (flash, CSP, SSR cost); separate files per mode.

## Consequences

CSS is static, cacheable, SSR-safe. Resolved-after-merge alias semantics must be documented and tested with conflict cases. Multi-element mixes of theme and mode on different nodes are unsupported in v0.1.
