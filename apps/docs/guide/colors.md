# Colours: generator, charts and colour vision

ThemeGraft computes more colours than a theme has to write: chart palettes, colour-vision-safe status colours and sidebar colours, all at WCAG contrast (ADR 0024). This page shows how to use them and how to tune the theme generator.

## Generate a theme with options

`themeFromColor` builds a complete light and dark theme from one brand colour (see [Let users personalize the theme](./personalize)). Four options shape it:

```js
import { themeFromColor, themeCssFromColor } from '@themegraft/core';

const theme = themeFromColor('#2563eb', {
  neutral: '#78716c', // warm grey neutrals (chroma capped, so they stay neutral)
  contrast: 'high', // 'standard' (AA) | 'medium' (6:1) | 'high' (7:1, AAA)
  variant: 'vibrant', // 'tonal' | 'vibrant' | 'neutral' | 'mono'
  saturation: 0.8, // 0 (grey) to 2; multiplies the brand chroma
});
const css = themeCssFromColor('#2563eb', { id: 'acme', variant: 'mono' });
```

| Option       | Values                                                                                                                                                  | Default    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `neutral`    | any colour: its hue (and a little of its chroma) tints backgrounds, surfaces, borders and text                                                          | brand hue  |
| `contrast`   | `standard`: 4.5:1 text, 3:1 focus ring. `medium`: 6:1 text. `high`: 7:1 text, 4.5:1 focus ring, 3:1 borders                                             | `standard` |
| `variant`    | `tonal`: the brand as given. `vibrant`: richer brand and accent, tinted neutrals. `neutral`: muted brand on greys. `mono`: black/white primary on greys | `tonal`    |
| `saturation` | `0`–`2`                                                                                                                                                 | `1`        |

Every combination keeps the guarantee: the unit tests generate 500 colours in each `variant` × `contrast` pair and check every text pair in both modes. Status colours keep their hues in every variant, since they carry meaning. Unknown values throw a `TypeError`.

## Chart colours

Every complete theme has eight categorical colours, `color.chart.1` to `color.chart.8` (`--tg-color-chart-1`…). When a theme does not set them, they are computed from its primary colour: hues a golden angle apart, so neighbouring series never look alike, each at least 3:1 on the surface in light and dark.

```css
.series-1 {
  fill: var(--tg-color-chart-1);
}
```

With Tailwind: `bg-chart-1`, `text-chart-2`, `fill-chart-3`, `stroke-chart-8`. A theme may set its own (`"color": { "chart": { "1": { "$type": "color", "$value": "#0055ff" } } }`).

## Colour vision (colour-blind safe statuses)

Red and green status colours look alike to about 1 in 12 men. Like GitHub, ThemeGraft computes a variant of the status colours for each kind of colour-vision deficiency, and a `vision` axis switches them on:

```html
<html data-tg-theme="minimal" data-tg-vision="protan-deutan"></html>
```

```js
runtime.setAxis('vision', 'protan-deutan'); // or 'tritan', or null for the theme's own
```

| Preset          | For                                             | Status colours                              |
| --------------- | ----------------------------------------------- | ------------------------------------------- |
| `default`       | everyone (no change)                            | the theme's                                 |
| `protan-deutan` | red-green deficiency (protanopia, deuteranopia) | success blue, danger orange, warning yellow |
| `tritan`        | blue-yellow deficiency (tritanopia)             | success cyan, danger red, warning amber     |

The axis swaps `color.success`, `color.danger`, `color.warning`, their foregrounds and subtle fills, and reorders the chart colours so neighbours stay distinct for that vision. Components keep reading the same variables, so nothing else changes. The values are tested with a simulation of each deficiency (Machado 2009, `simulateCvd` in `@themegraft/core/color`): status colours at least 15 apart (OKLab ΔE × 100) as that vision sees them, text on every fill at 4.5:1. The picker lists the axis under "Customize".

The variants are also tokens (`color.protanDeutan.success`, `color.tritan.chart.3`…), so a theme can set them.

## A sidebar in any colour

The `nav` axis has a `custom` preset for a sidebar colour the user picks. `navColorTokens(hex)` computes the text, muted text, border, hover and active item at AA for any colour; the personalizer applies and remembers it:

```js
import { createPersonalizer } from '@themegraft/core/personalize';

const personalizer = createPersonalizer(runtime);
personalizer.setNavColor('#0f172a'); // sets --tg-nav-custom-*, selects nav: custom, stores tg:nav
personalizer.setNavColor(null); // back to the theme's sidebar
```

`navColorTokens('#0f172a')` alone returns the eight `nav.*` colours, for a server or a theme file. The same colour serves light and dark mode.
