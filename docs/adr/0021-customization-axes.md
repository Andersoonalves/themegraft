# ADR 0021 — Customization axes: change one part of the look without changing the theme

Status: Accepted (2026-12-11). Part of the unpublished 0.2.0. Builds on ADR 0020.

## Context

ADR 0020 gave every theme a personality (inputs, buttons, cards, density, navigation…), but the only way to change it was to switch the whole theme. The owner asked for separate settings: "I pick a theme, but I can change the buttons inside that theme", with a setting each for the sidebar, the buttons and the density. An Angular admin panel about to adopt ThemeGraft listed three gaps:

1. Parts of the look that the end user or the app switches independently of the theme, at runtime, without reload or recompiling the theme.
2. Shell / sidebar tokens (background, text, active and hover item, border, width). The panel had its own `--km-sb-*` variables.
3. Extra colour roles: a secondary action colour, info, soft status fills (success/warning/danger/info backgrounds), surface and text levels, an inverse surface.

0.1.0 themes, AI-made themes and `themeFromColor` output must stay valid unchanged: everything new is optional.

## Decision

### Axes are attributes, presets are CSS variables

- Nine axes, each a `data-tg-<axis>` attribute on `<html>` or any element: `density` (compact, comfortable, spacious), `radius` (sharp, subtle, rounded, round), `font` (system, serif, editorial, mono), `button` (rounded, pill, square, caps), `input` (outlined, filled, underlined), `card` (bordered, flat, elevated, glass), `nav` (surface, tinted, inverse, brand), `badge` (pill, rounded, caps), `table` (plain, headed, striped). No attribute means the theme's own look.
- A preset only rewrites the `--tg-*` variables of its part, **in terms of the active theme's variables** (`--tg-button-radius: var(--tg-radius-full)`, `--tg-nav-background: var(--tg-color-inverse-surface)`). So one preset works with every theme and mode, scoped themes included, and nothing is generated per theme. Presets live in code as `AXES` (`@themegraft/core`); `axesCss()` turns them into one static stylesheet, shipped as `@themegraft/core/axes.css` (about 13 KB unminified).
- Specificity, not order, makes an axis win. Each preset rule is `[a="v"][a="v"][a="v"], [a="v"] [data-tg-theme]:not([a])`: (0,3,0) on both branches, above a compiled theme's (0,1,0) base block and (0,2,0) mode block, whatever order the stylesheets load in. The second branch re-applies the preset on nested theme scopes (`tgScope`, picker previews), because a scope redeclares every theme variable on itself; a scope that sets the same axis itself wins with the first branch. A preset never references the variable it sets (that would be a CSS cycle; a unit test checks it).
- Part axes come after global ones in the stylesheet: `radius` sets every component radius, and `button` (same weight, later) overrides the button radius when both are set.
- `density` is now an axis; the theme still sets the default (`control.height` and the paddings).

### Runtime, persistence and first paint

- `createRuntime` gains `getAxes()`, `setAxis(axis, preset | null)`, `setAxes()`, `resetAxes()`, `RuntimeState.axes`, `defaultAxes` (the app's choice until the user picks) and the `tg:axes` storage key (JSON). `null` means "back to the theme" and is stored, so it also masks an app default. Unknown axes or presets throw; unknown stored values are ignored.
- When an axis is applied and the page does not load `axes.css` (detected with the `--tg-axes` sentinel the stylesheet sets on `:root`), the runtime adds it as `<style id="tg-axes">` (`injectAxesCss: false` turns that off, for strict CSP).
- `antiFlashSnippet({ axes: true, defaultAxes })` sets the stored attributes before first paint; only known presets are ever written.
- `<tg-theme-picker>` gains a collapsible "Customize" section, one labelled `<select>` per axis plus "Reset to theme" (`axes="density button nav"` limits it, `axes="none"` hides it). `ThemePickerController` gains optional `getAxes`/`setAxis`, so existing controllers keep working.
- Angular: `ThemeGraftService.axes` (signal), `setAxis`, `setAxes`, `resetAxes`; `defaultAxes` and `injectAxesCss` in `provideThemeGraft`; `[tgScopeAxes]` on `tgScope`; `<themegraft-theme-picker axes="…">`.

### New optional tokens

- Shell (added to `DERIVED_TOKENS`, aliases like ADR 0020): `nav.width` (16rem), `nav.background`, `nav.foreground`, `nav.mutedForeground`, `nav.border`, `nav.hoverBackground`, `nav.itemHeight` (`{control.heightSm}`), `nav.itemPaddingX` (`{space.3}`).
- Colours (`DERIVED_COLORS`): `color.info`/`infoForeground`, `color.secondaryFill`/`secondaryFillForeground`, `color.{success,warning,danger,info}Subtle` and `…SubtleForeground`, `color.surface2`/`surface3`, `color.text2`/`text3`, `color.inverseSurface`/`inverseForeground`. They need arithmetic (mixing a status colour into the surface, moving text until it reaches 4.5:1), which an alias cannot express, so `resolveTheme` computes them after alias resolution, mode by mode, for a contract-complete theme that leaves them out; `themeFromColor` runs the same function. Every foreground is pushed to WCAG AA against its background (text levels against background, surface and surface 2). They can be set by a theme or targeted by overrides like any token. `color.secondary` was not used because the official themes already have a `color.secondary` palette group.
- Contract version stays `0.1`: adding optional tokens is a minor change (contract §5).

### Integrations, tools

- Tailwind: `bg-nav`, `text-nav-foreground`, `bg-nav-active`, `w-nav`, `h-nav-item`, `rounded-nav-item`, `bg-info`, `bg-secondary`, `bg-success-subtle`…, `bg-surface-2`, `text-text-2`, `bg-inverse`, all with fallbacks. Axes need nothing: utilities already read the variables.
- Angular Material: buttons take `control.height`, form fields the M3 density math (`control.height + 1rem`), sidenav and nav-list follow the shell tokens; the mapping is also declared on elements that carry an axis, so an axis on a container restyles Material inside it.
- PrimeNG: form field and button vertical padding follow `control.height`.
- MCP `list_axes` (axes, presets, variables, optional stylesheet); CLI `themegraft axes [--css] [-o file]`. Applying axes is an attribute, so no "apply" tool is needed.

## Alternatives

- Axes as theme overrides compiled per theme (`resolveTheme(theme, { overrides })`): exact values, but one CSS per theme × axis combination, or a compile in the page on every change.
- Cascade layers (`@layer themes, axes`): clean ordering, but compiled theme CSS is unlayered and would always win; changing that breaks every existing stylesheet.
- One "style" keyword per part read by apps (`--tg-input-style: filled`): every app would have to implement each variant (rejected in ADR 0020 for the same reason).

## Consequences

- Axis presets are public surface: renaming an axis or a preset id later is a breaking change. Adding presets or axes is not.
- A three-level nesting with different values of the same axis on the two outer levels and no value on the inner scope resolves by stylesheet order, not by nearest ancestor (CSS has no nearest-ancestor selector). Set the axis on the scope itself to be exact.
- Compiled CSS of a complete theme grows by about 30 variables; the axes stylesheet is separate and cached.
- Not done: a text-size axis (needs a font-size scale token first), an axis for focus style, PrimeNG menu colours from the shell tokens (PrimeNG's `navigation` tokens also style overlay menus).
