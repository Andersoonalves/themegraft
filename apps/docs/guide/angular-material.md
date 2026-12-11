# Angular Material

`@themegraft/material` defines Angular Material's M3 system tokens (`--mat-sys-*`) from the ThemeGraft tokens. Stock Material components then follow the active theme and mode live: no Sass theme per theme, no change to your templates. Tested with Angular Material 21 (the example and its end-to-end tests) and 22 (the unit test compiles `mat.theme()` and checks every token). The peer range names only those two majors; Angular Material 20 is not tested here yet.

::: warning Not on npm yet
`@themegraft/material` is merged but not released. Until it is, use it from the repository (`packages/material`).
:::

## Set it up

```sh
npm install @themegraft/core @themegraft/material   # plus @themegraft/angular for the service
```

```css
/* src/styles.css: instead of @include mat.theme(...) */
@import '@themegraft/material';
```

Then set up ThemeGraft as usual ([Angular reference](../reference/angular)): load the theme CSS, add the anti-flash snippet and `provideThemeGraft()`. Material needs no provider of its own.

If you keep a `mat.theme()` include (for example during a migration), the ThemeGraft values win: they are declared on `:root`, more specific than `html`.

## What it maps

| Material system tokens                                                              | From                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `primary`, `on-primary`                                                             | `color.primary`, `color.primaryForeground`                           |
| `primary-container`, `secondary-container`, `tertiary-container`, `error-container` | the role tinted on the surface (`color-mix`), text in the foreground |
| `secondary`, `tertiary`                                                             | `color.accent` (falls back to primary)                               |
| `error`, `on-error`                                                                 | `color.danger`, `color.dangerForeground`                             |
| `background`, `surface`, `surface-container-*`, `surface-variant`                   | `color.background`, `color.surface`, steps towards `color.muted`     |
| `on-surface`, `on-surface-variant`, `outline`, `outline-variant`                    | foregrounds, `color.mutedForeground`, `color.border`                 |
| `level0` … `level5`                                                                 | `shadow.sm`, `shadow.md`, `shadow.lg`                                |
| `corner-*`                                                                          | `radius.sm`, `radius.md`, `radius.lg` (`corner-full` stays round)    |
| `display-*`, `headline-*`, `title-large`                                            | `font.family.heading`, the theme's size scale, `font.weight.bold`    |
| `body-*`, `label-*`, `title-medium/small`                                           | `font.family.body`, `font.size.*`, `font.lineHeight.body`            |

Buttons and button toggles take `radius.md` instead of M3's pill shape, so they match the theme's other controls. Override `--mat-button-*-container-shape` if you want pills back.

Density and the sidebar follow ThemeGraft too (ADR 0021): buttons take `--tg-control-height`, form fields the M3 density math (`control.height + 1rem`, so 56px at the default 2.5rem), and `mat-sidenav` / nav lists the shell tokens (`--tg-nav-*`). The mapping is also declared on any element with a customization axis (`data-tg-density`, `data-tg-nav`…), so `data-tg-density="compact"` on a container makes the Material components inside it compact. See [Customize parts](./customize-parts).

## Modes and scopes

The mapping is declared on `:root` and on every `[data-tg-theme]` element, so it follows mode switches and [scoped themes](./modes-composition-scope): a Material component inside a `tgScope` uses the scope's theme. Overlays (menus, dialogs, tooltips) render at the end of `<body>` and use the page theme.

## Limits

- Material has more color roles than the ThemeGraft contract; containers, surface steps and outlines are derived with `color-mix()`, so they are close to, not identical to, a Material-generated palette.
- Fixed roles (`primary-fixed`…) do not stay fixed across modes; they follow the theme.

Example: [`examples/angular-libraries`](https://github.com/Andersoonalves/themegraft/tree/main/examples/angular-libraries), route `#/material`. Decision record: ADR 0019.
