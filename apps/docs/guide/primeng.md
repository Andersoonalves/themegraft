# PrimeNG

`@themegraft/primeng` is a PrimeNG (styled mode) preset whose design tokens read the ThemeGraft tokens. Stock PrimeNG components then follow the active theme and mode live, with no change to your templates.

::: warning Not on npm yet
`@themegraft/primeng` is merged but not released. Until it is, use it from the repository (`packages/primeng`).
:::

::: danger PrimeNG 22 is not MIT
From PrimeNG 22, PrimeNG and `@primeuix/themes` 3 use the commercial PrimeUI License: free under the Community License for small organizations and non-commercial open source, with a license key (without one, PrimeNG shows an "Invalid PrimeUI License" banner). PrimeNG 20 and 21 and `@primeuix/themes` 2 are MIT. `@themegraft/primeng` itself is MIT and bundles no PrimeUI code; check which license applies to you before choosing a PrimeNG version.
:::

## Set it up

```sh
npm install @themegraft/core @themegraft/primeng primeng @primeuix/themes
```

```ts
import { providePrimeNG } from 'primeng/config';
import { THEMEGRAFT_DARK_MODE_SELECTOR, ThemeGraftPreset } from '@themegraft/primeng';

bootstrapApplication(App, {
  providers: [
    provideThemeGraft({ themes: ['minimal', 'midnight'], defaultTheme: 'minimal' }),
    providePrimeNG({
      theme: {
        preset: ThemeGraftPreset,
        options: { darkModeSelector: THEMEGRAFT_DARK_MODE_SELECTOR },
      },
    }),
  ],
});
```

`darkModeSelector` matters with PrimeNG 20 and 21: without it, PrimeNG's dark tokens follow the OS preference instead of the ThemeGraft mode.

Another base preset: `withThemeGraft(Lara)` (or `definePreset(Nora, themeGraftTokens(Nora))` to add your own overrides).

| Export                          | What it is                                                                |
| ------------------------------- | ------------------------------------------------------------------------- |
| `ThemeGraftPreset`              | Aura with ThemeGraft colors, radius, fonts, shadows and motion            |
| `withThemeGraft(base)`          | the same for any PrimeUIX preset                                          |
| `themeGraftTokens(base?)`       | only the overrides, shaped for the base preset's `@primeuix/themes` major |
| `themeGraftPalette(color)`      | a 50–950 palette around one CSS color                                     |
| `THEMEGRAFT_DARK_MODE_SELECTOR` | `[data-tg-mode="dark"]`                                                   |

## What it maps

- `primary` palette and colors, `surface` ramp, `highlight`, `text`, `content`, `formField`, `overlay`, `list`, `navigation`: from the color tokens (hover, active and tints with `color-mix()`).
- Severities: `danger` ← `color.danger`, `success` ← `color.success`, `warn` ← `color.warning` (optional tokens fall back to Aura's hue). `info`, `help` and `contrast` keep Aura's colors.
- Border radius `xs` … `xl` ← `radius.*`; font family, size and line height ← `font.*`; overlay and card shadows ← `shadow.*`; transitions ← `motion.duration.fast`.

Form fields and buttons take their vertical padding from `--tg-control-height`, so the density axis (`data-tg-density="compact"`) makes them shorter; the button and field shape follow the button, field and corners axes (ADR 0021). See [Customize parts](./customize-parts).

## Modes and scopes

PrimeUIX picks palette steps with `light-dark()` (PrimeNG 22) or a dark selector (PrimeNG 20, 21); both follow the ThemeGraft mode. PrimeNG declares its variables on `:root` only, so a [scoped theme](./modes-composition-scope) does **not** restyle PrimeNG components inside the scope: they use the page theme.

## Versions

Peer `@primeuix/themes` `^2.0.3` (the MIT line: PrimeNG 20 and 21). The tests and the example run PrimeNG 21 with `@primeuix/themes` 2. `@primeuix/themes` 3 and PrimeNG 22 are under the PrimeUI License and are not tested here, so they are outside the range; the code for their token shape exists but is unverified.

Example: [`examples/angular-libraries`](https://github.com/Andersoonalves/themegraft/tree/main/examples/angular-libraries), route `#/primeng`. Decision record: ADR 0019.
