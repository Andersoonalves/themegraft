# Tailwind CSS

`@themegraft/tailwind` points Tailwind CSS v4 theme variables at the ThemeGraft tokens. Utilities such as `bg-primary`, `rounded-md` or `font-heading` then follow the active theme and mode, with no rebuild and no extra classes. Works with any theme, including one [generated from a website or image](./extract).

::: warning Not on npm yet
`@themegraft/tailwind` is merged but not released. Until it is, use it from the repository (`packages/tailwind`).
:::

## Set it up

```sh
npm install @themegraft/core @themegraft/tailwind tailwindcss
```

```css
/* your main CSS file */
@import 'tailwindcss';
@import '@themegraft/tailwind';
```

Load the theme CSS and set `data-tg-theme` / `data-tg-mode` as in [Getting started](./getting-started) (runtime plus anti-flash snippet). Then write ordinary Tailwind:

```html
<body class="bg-background text-foreground font-sans">
  <button class="rounded-md bg-primary px-tg-4 py-tg-2 text-primary-foreground hover:bg-primary/90">
    Save
  </button>
</body>
```

## What it maps

| Utilities                                                                                                                             | Token                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `*-background`, `*-foreground`                                                                                                        | `color.background`, `color.foreground`                              |
| `*-surface`, `*-surface-foreground`                                                                                                   | `color.surface`, `color.surfaceForeground`                          |
| `*-muted`, `*-muted-foreground`                                                                                                       | `color.muted`, `color.mutedForeground`                              |
| `*-border`, `*-focus-ring`                                                                                                            | `color.border`, `color.focusRing`                                   |
| `*-primary`, `*-primary-foreground`, `*-danger`, `*-danger-foreground`                                                                | `color.primary…`, `color.danger…`                                   |
| `*-accent`, `*-success(-foreground)`, `*-warning(-foreground)`                                                                        | optional tokens, falling back to primary or danger                  |
| `font-sans`, `font-body`, `font-heading`, `font-mono`                                                                                 | `font.family.*`                                                     |
| `text-sm`, `text-base`/`text-md`, `text-lg`, `text-xl`, `text-2xl`                                                                    | `font.size.*`                                                       |
| `font-normal`, `font-medium`, `font-bold`, `leading-body`, `tracking-heading`                                                         | `font.weight.*`, `font.lineHeight.body`, `font.tracking.heading`    |
| `rounded-sm`, `rounded-md`, `rounded-lg` (`rounded-xl` = lg × 1.5)                                                                    | `radius.*`                                                          |
| `shadow-sm`, `shadow-md`, `shadow-lg`                                                                                                 | `shadow.*`                                                          |
| `p-tg-1` … `p-tg-8` (any spacing utility: `gap-tg-4`, `mt-tg-6`…)                                                                     | `space.1` … `space.8`                                               |
| `ease-standard`                                                                                                                       | `motion.easing.standard`                                            |
| `*-info`, `*-secondary`, `*-{success,warning,danger,info}-subtle(-foreground)`                                                        | computed colours (ADR 0021), falling back to required ones          |
| `*-surface-2`, `*-surface-3`, `*-text-2`, `*-text-3`, `*-inverse(-foreground)`                                                        | surface and text levels, inverse surface                            |
| `bg-nav`, `text-nav-foreground`, `text-nav-muted`, `border-nav-border`, `bg-nav-hover`, `bg-nav-active`, `text-nav-active-foreground` | shell / sidebar tokens (`nav.*`)                                    |
| `w-nav`, `h-nav-item`, `px-nav-item-x`, `rounded-nav-item`                                                                            | `nav.width`, `nav.itemHeight`, `nav.itemPaddingX`, `nav.itemRadius` |
| `bg-chart-1` … `bg-chart-8` (also `text-`, `fill-`, `stroke-`, `border-`)                                                             | chart colours `color.chart.N` (ADR 0024)                            |

Customization axes (`data-tg-button="pill"`, `data-tg-density="compact"`…) need nothing more: the utilities read the variables the axes rewrite. See [Customize parts](./customize-parts).

`*` is any color utility: `bg-`, `text-`, `border-`, `ring-`, `outline-`, `fill-`… Opacity modifiers work (`bg-primary/10`). Tailwind's own palette (`bg-blue-500`…) and numeric spacing stay available.

## Modes and scopes

- `dark:` follows `data-tg-mode="dark"`, the mode ThemeGraft resolved (so the `system` preference works), not the OS setting directly. Usually you need no `dark:` at all: the tokens already change per mode.
- Utilities emit `var(--tg-*)` (Tailwind's `@theme inline`), so an element with its own `data-tg-theme` (a [scope](./modes-composition-scope)) restyles everything inside it.

## Limits

- Tailwind CSS v4 only (v3's JavaScript config cannot read CSS-first themes).
- Shadow color utilities (`shadow-primary`) do not recolor the theme's shadows, which are complete values.

Example: [`examples/tailwind`](https://github.com/Andersoonalves/themegraft/tree/main/examples/tailwind). Decision record: ADR 0019.
