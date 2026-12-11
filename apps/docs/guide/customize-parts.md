# Customize parts without changing the theme

A theme is the starting point. On top of it, each part of the look can be switched on its own: keep **Ember**, but make the buttons pills, the sidebar dark and the tables compact. No other theme, no rebuild, no reload (ADR 0021).

![Minimal with compact density, pill buttons, an inverse sidebar and elevated cards](https://raw.githubusercontent.com/Andersoonalves/themegraft/main/docs/screenshots/axes-minimal-compact-inverse.png)

## The axes

| Axis          | Attribute         | Presets                                 | What changes                                                                                          |
| ------------- | ----------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Density       | `data-tg-density` | compact, comfortable, spacious          | control heights, field/button/card/table/nav padding                                                  |
| Corners       | `data-tg-radius`  | sharp, subtle, rounded, round           | the radius scale and every component radius                                                           |
| Typeface      | `data-tg-font`    | system, serif, editorial, mono          | heading (and body) font stacks, system fonts only                                                     |
| Buttons       | `data-tg-button`  | rounded, pill, square, caps             | button shape, case and tracking                                                                       |
| Fields        | `data-tg-input`   | outlined, filled, underlined            | input fill, border and radius                                                                         |
| Cards         | `data-tg-card`    | bordered, flat, elevated, glass         | card fill, border, shadow and blur                                                                    |
| Sidebar       | `data-tg-nav`     | surface, tinted, inverse, brand, custom | sidebar colours, hover and active item (`custom`: [any colour](./colors#a-sidebar-in-any-colour))     |
| Badges        | `data-tg-badge`   | pill, rounded, caps                     | badge shape and case                                                                                  |
| Tables        | `data-tg-table`   | plain, headed, striped                  | header fill and row stripes                                                                           |
| Colour vision | `data-tg-vision`  | default, protan-deutan, tritan          | [colour-blind safe](./colors#colour-vision-colour-blind-safe-statuses) status colours and chart order |

Accessibility and style axes (ADR 0022):

| Axis         | Attribute          | Presets                     | What changes                                                    |
| ------------ | ------------------ | --------------------------- | --------------------------------------------------------------- |
| Text size    | `data-tg-text`     | sm, md, lg, xl              | every font size (×0.875, ×1, ×1.125, ×1.25)                     |
| Typeface     | `data-tg-font`     | … legible                   | Atkinson Hyperlegible for body and headings                     |
| Text spacing | `data-tg-spacing`  | normal, relaxed             | line, letter, word and paragraph spacing (WCAG 1.4.12)          |
| Shadows      | `data-tg-shadow`   | none, soft, strong          | the shadow scale, button and card shadows                       |
| Borders      | `data-tg-border`   | none, hairline, strong      | border widths and, for strong, a darker border colour           |
| Focus ring   | `data-tg-focus`    | subtle, ring, bold          | focus outline width and offset                                  |
| Motion       | `data-tg-motion`   | full, reduced, none, system | every duration (×1, ×0.4, ×0); system follows the OS setting    |
| Contrast     | `data-tg-contrast` | standard, more, system      | stronger secondary text and borders, solid cards, thicker focus |

`system` follows `prefers-reduced-motion` / `prefers-contrast` in CSS, with no script. `axes.css` also turns glass cards solid when the user asks for reduced transparency or uses forced colours (Windows high contrast), and keeps the focus ring visible there.

No attribute means "what the theme defines". Every preset is written in terms of the active theme's own variables (`--tg-button-radius: var(--tg-radius-full)`), so it works with every theme, in light and dark, and inside scoped themes. The full list of variables each preset sets is `AXES` in `@themegraft/core`, `themegraft axes` on the command line, or `list_axes` in the MCP server.

## Plain HTML

```html
<html data-tg-theme="ember" data-tg-mode="light" data-tg-button="pill" data-tg-nav="inverse">
  <head>
    <link rel="stylesheet" href="/themes/ember.css" />
    <link rel="stylesheet" href="/node_modules/@themegraft/core/dist/axes.css" />
  </head>
  <body>
    …
    <aside data-tg-density="compact">only this sidebar is compact</aside>
  </body>
</html>
```

Bundlers: `import '@themegraft/core/axes.css'`. Axes work on any element: the attribute changes that element and everything inside it.

## At runtime

```js
import { createRuntime } from '@themegraft/core/runtime';

const runtime = createRuntime({
  themes: ['minimal', 'ember'],
  defaultTheme: 'minimal',
  defaultAxes: { density: 'compact' }, // the app's own choice, until the user picks
});

runtime.setAxis('button', 'pill'); // applies on <html> and saves it (localStorage "tg:axes")
runtime.setAxes({ nav: 'inverse', card: 'elevated' });
runtime.setAxis('button', null); // back to the theme's buttons
runtime.getAxes(); // { density: 'compact', nav: 'inverse', card: 'elevated' }
runtime.resetAxes(); // drop the user's choices: back to defaultAxes, then the theme
```

If the page does not load `axes.css`, the runtime adds it as `<style id="tg-axes">` the first time an axis applies (`injectAxesCss: false` turns that off, for a strict CSP). Unknown axes or presets throw; unknown stored values are ignored.

To restore the choice before first paint, add `axes: true` (and the same `defaultAxes`) to the [anti-flash snippet](./ssr-and-no-flash) and load `axes.css` in `<head>`:

```js
antiFlashSnippet({ defaultTheme: 'minimal', axes: true, defaultAxes: { density: 'compact' } });
```

## In the theme picker

`<tg-theme-picker>` offers ready-made **Style** looks (several axes at once), **Reading and accessibility** (text size slider, on/off switches, colour-blind friendly colours) and a folded **Fine-tune** with every axis drawn as mini previews and "Reset to theme" (ADR 0026). `axes="density button nav"` shows only those, `axes="none"` hides the section. See [Let users personalize the theme](./personalize).

## Angular

```ts
provideThemeGraft({ themes, defaultTheme: 'minimal', defaultAxes: { density: 'compact' } });

const tg = inject(ThemeGraftService);
tg.axes(); // signal: { density: 'compact' }
tg.setAxis('nav', 'inverse');
tg.resetAxes();
```

```html
<section tgScope="midnight" [tgScopeAxes]="{ density: 'spacious', card: 'glass' }">…</section>
<themegraft-theme-picker axes="density button nav" />
```

## Styling your app for the axes

Axes only change `--tg-*` variables, so an app follows them as long as its components read the personality and shell tokens instead of hard-coded values:

```css
.sidebar {
  width: var(--tg-nav-width);
  background: var(--tg-nav-background);
  color: var(--tg-nav-foreground);
  border-right: 1px solid var(--tg-nav-border);
}
.sidebar a {
  min-height: var(--tg-nav-item-height);
  padding: 0 var(--tg-nav-item-padding-x);
  border-radius: var(--tg-nav-item-radius);
  color: var(--tg-nav-muted-foreground);
}
.sidebar a:hover {
  background: var(--tg-nav-hover-background);
  color: var(--tg-nav-foreground);
}
.sidebar a[aria-current='page'] {
  background: var(--tg-nav-active-background);
  color: var(--tg-nav-active-foreground);
  box-shadow: inset 3px 0 0 var(--tg-nav-active-indicator);
}
.badge-success {
  background: var(--tg-color-success-subtle);
  color: var(--tg-color-success-subtle-foreground);
}
```

For the reading axes, also read the body text and selection tokens:

```css
body {
  font-size: var(--tg-font-size-md);
  line-height: var(--tg-font-line-height-body);
  letter-spacing: var(--tg-font-tracking-body);
  word-spacing: var(--tg-font-word-spacing);
}
p + p {
  margin-top: var(--tg-space-paragraph);
}
::selection {
  background: var(--tg-color-selection);
  color: var(--tg-color-selection-foreground);
}
html {
  scrollbar-color: var(--tg-color-scrollbar-thumb) var(--tg-color-scrollbar-track);
}
button {
  transition: background-color var(--tg-motion-duration-fast) var(--tg-motion-easing-standard);
}
```

The `legible` typeface names Atkinson Hyperlegible but does not load it. Load it yourself (self-hosted, or Google Fonts: `Atkinson Hyperlegible Next`); without it, the system sans-serif is used.

`text` and `motion` change sizes and durations on an element that carries a theme (`<html>`, a `tgScope`): the scale multiplies the theme's compiled `calc()` values where they are declared. The other axes work on any element.

The extra colour roles (`--tg-color-info`, `--tg-color-secondary-fill`, `--tg-color-*-subtle`, `--tg-color-surface2`, `--tg-color-text2`, `--tg-color-inverse-surface`…) are computed for every complete theme at WCAG AA; see the [theme contract](./contract). Tailwind, Angular Material and PrimeNG already read these variables, so the axes reach their components too.
