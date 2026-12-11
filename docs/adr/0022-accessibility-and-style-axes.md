# ADR 0022 — Accessibility and style axes: text size, contrast, motion, focus, reading, shadows, borders

Status: Accepted (2026-12-11). Part of the unpublished 0.2.0. Extends ADR 0021.

## Context

ADR 0021 let users change one part of the look (buttons, cards, sidebar…) on top of any theme. The owner asked for the most complete personalization possible. A market review (Radix Themes, Material 3, GitHub and Discord appearance settings, Slack, accessibility widgets) showed what users expect to tune on their own: text size, contrast, motion, focus visibility, a legible typeface, text spacing, and the global feel of shadows and borders, plus selection and scrollbar colours. ADR 0021 left out a text-size axis (no scale token) and a focus axis.

Everything stays optional: 0.1.0 themes, AI-made themes and `themeFromColor` output stay valid and render as before.

## Decision

### Scales compiled into sizes and durations

A preset cannot reference the variable it sets (ADR 0021), so `font.size.md: calc(var(--tg-font-size-md) * 1.25)` is impossible. Two optional `number` tokens, `font.scale` and `motion.scale` (default `1`), are multipliers, and the compiler writes every `font.size.*` as `calc(<size> * var(--tg-font-scale, 1))` and every `motion.duration.*` as `calc(<duration> * var(--tg-motion-scale, 1))`. The axes set only the scale. CSS compiled by an older core keeps plain values: the axes then do nothing to it, nothing breaks.

### New axes

| Axis       | Presets                     | Sets                                                                                                                                         |
| ---------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`     | sm, md, lg, xl              | `font.scale` 0.875, 1, 1.125, 1.25                                                                                                           |
| `spacing`  | normal, relaxed             | `font.tracking.body`, `font.wordSpacing`, `space.paragraph`; relaxed also `font.lineHeight.body`                                             |
| `shadow`   | none, soft, strong          | `shadow.sm`, `shadow.md`, `button.shadow`, `card.shadow`                                                                                     |
| `border`   | none, hairline, strong      | `border.width.*`, card/button border widths; strong also `color.border`, input/card/nav borders                                              |
| `focus`    | subtle, ring, bold          | `focus.width`, `focus.offset` (1/1, 2/2, 3/3 px)                                                                                             |
| `motion`   | full, reduced, none, system | `motion.scale` 1, 0.4, 0; `system` = `none` while `prefers-reduced-motion: reduce`                                                           |
| `contrast` | standard, more, system      | more: muted/text2/text3 toward the foreground, a 3:1 border, solid outlined cards, 3px focus; `system` = more while `prefers-contrast: more` |

`font` gains `legible`: Atkinson Hyperlegible (Next, then the original) with the system sans-serif stack as fallback. Only the family name ships; the app loads the font (OFL), as for every theme font (ADR 0020).

`relaxed` meets WCAG 1.4.12 text spacing: letter 0.12em, word 0.16em, paragraph 2em, line height 1.7 (the criterion asks for at least 1.5; the official themes already use 1.45 to 1.6, so 1.7 never tightens one).

- **System values work without JavaScript.** `AxisDefinition.system` names a media query and a preset; `axesCss()` emits that preset for `[data-tg-<axis>="system"]` inside the `@media` block. `standard` and `system` are empty presets (no rule outside the media query): the theme's own look.
- **Order.** Global axes (`text`, `font`, `spacing`, `shadow`, `border`, `focus`, `motion`) come before the part axes, as in ADR 0021. `contrast` comes last on purpose: more contrast wins over the card axis, so a glass or flat card becomes a solid, outlined surface.
- **Contrast is computed by the browser.** `more` uses `color-mix(in oklab, foreground p%, background)`, so it works with any theme, generated or scoped. A unit test replays the mix on the six official themes in both modes: every contract pair stays AA, muted/text2/text3 reach 4.5:1 on background, surface, surface 2 and muted and never lose contrast, and the border reaches 3:1 on background and surface.
- **Fallbacks in `axes.css`.** Under `prefers-reduced-transparency: reduce` and `forced-colors: active`, `card.blur` becomes 0 everywhere and the glass preset gets an opaque `color.surface`. Under forced colours, the focus ring uses the system `Highlight` colour and 3px width. Selectors weigh (0,4,0), above the presets. No parallel design: the theme stays, only translucency and focus change.

### New optional tokens

- `DERIVED_TOKENS`: `font.scale` (1), `font.tracking.body` (`normal`), `font.wordSpacing` (`normal`), `space.paragraph` (`{space.4}`), `motion.scale` (1).
- `DERIVED_COLORS` (computed per mode, like ADR 0021): `color.selection` (primary mixed into the background, 22% light / 35% dark) and `color.selectionForeground` (foreground pushed to AA on it); `color.scrollbarTrack` (background) and `color.scrollbarThumb` (background 25–30% toward foreground, at least 3:1 on the track). Apps use them with `::selection` and `scrollbar-color`.
- `themeFromColor` carries the defaults explicitly, so its CSS equals the validated path.
- Contract stays `0.1`: optional tokens are a minor change (contract §5).

### Integrations and tools

- Tailwind: `bg-selection`, `text-selection-foreground`, `scrollbar-thumb`/`scrollbar-track` colours, `tracking-body`, `mt-paragraph`/`space-y-paragraph`. Text sizes already read `--tg-font-size-*`, so the text axis reaches every `text-*` utility.
- Angular Material: focus indicator colour and width (`--mat-focus-indicator-*`, used with strong focus indicators). Typography already reads the font sizes.
- PrimeNG: no change needed; its preset already reads font size, motion duration, focus width and offset.
- MCP `list_axes` returns the `system` media query of an axis. The picker, CLI and playground iterate `AXIS_NAMES`, so the new axes appear by themselves.

## Alternatives

- `prefers-*` media queries in the compiled theme CSS: always on, no user choice, and one copy per theme.
- Presets with fixed sizes per text step (`font.size.md: 1.125rem`): ignores the theme's own scale.
- Computing contrast-more colours in JavaScript per theme: exact, but needs a compile in the page and misses scoped and generated themes.

## Consequences

- Every compiled `--tg-font-size-*` and `--tg-motion-duration-*` value is now a `calc()`. JavaScript reading these variables gets the expression, not a length; read the computed `font-size` or `transition-duration` of an element instead.
- `text` and `motion` change the sizes on an element that carries a theme (`<html>`, a `tgScope`, the picker previews): a custom property is computed where it is declared, so setting the scale on a plain container inside the theme does not resize the already-computed sizes. Other axes work on any element.
- The axes stylesheet grows to about 20 KB unminified.
- Not done: a colour-blindness mode (needs a palette strategy, not a token remap), a dyslexia font bundle, per-user custom scales beyond the presets.
