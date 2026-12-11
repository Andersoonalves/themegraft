# ThemeGraft Contract (draft)

The contract is the agreement between **themes** and **apps**: which tokens exist, and what an app must do to be themable. Status: draft for v0.1; token names may change until 1.0.

## 1. Theme side

A theme is a DTCG 2025.10 token file. ThemeGraft metadata sits in the root `$extensions["dev.themegraft"]`:

```json
{
  "$schema": "https://themegraft.dev/schema/theme-0.1.json",
  "$extensions": {
    "dev.themegraft": {
      "contract": "0.1",
      "id": "minimal",
      "name": "Minimal",
      "version": "1.0.0",
      "license": "MIT",
      "author": "ThemeGraft",
      "modes": ["light", "dark"],
      "defaultMode": "light",
      "extends": []
    }
  },
  "color": {
    "background": {
      "$type": "color",
      "$value": "#ffffff",
      "$extensions": { "dev.themegraft": { "mode": { "dark": "#0b0f19" } } }
    },
    "primary": { "$type": "color", "$value": "{color.blue.600}" }
  }
}
```

- `mode.<name>` on a token overrides its value in that mode. Missing mode value → falls back to the base `$value`.
- Aliases use DTCG `{path.to.token}` syntax. Cycles and unresolved aliases are errors.
- Required `dev.themegraft` fields: `contract`, `id`, `name`, `version`, `modes`. Optional: `license`, `author`, `description`, `tags`, `defaultMode`, `extends`.

## 2. Required tokens (minimal contract)

A theme at **level 1** must define these semantic tokens. Everything else is optional.

| Group      | Tokens (CSS variable = `--tg-` + path with dashes)                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color      | `color.background`, `color.foreground`, `color.surface`, `color.surfaceForeground`, `color.muted`, `color.mutedForeground`, `color.border`, `color.primary`, `color.primaryForeground`, `color.danger`, `color.dangerForeground`, `color.focusRing` |
| Typography | `font.family.body`, `font.family.heading`, `font.family.mono`, `font.size.sm`, `font.size.md`, `font.size.lg`, `font.weight.regular`, `font.weight.bold`, `font.lineHeight.body`                                                                    |
| Shape      | `radius.sm`, `radius.md`, `radius.lg`                                                                                                                                                                                                               |
| Space      | `space.1` … `space.8` (scale)                                                                                                                                                                                                                       |
| Elevation  | `shadow.sm`, `shadow.md`                                                                                                                                                                                                                            |
| Motion     | `motion.duration.fast`, `motion.duration.base`, `motion.easing.standard`                                                                                                                                                                            |

A theme may add any extra tokens. Apps may rely on the tokens above and, in a contract-complete theme, on the personality tokens of §2a.

## 2a. Personality tokens (optional)

Colours alone make every theme look like the same app in a different paint. Personality tokens let a theme decide how it _feels_: type roles, density, borders, focus, and the style of inputs, buttons, cards, badges, tables and navigation (ADR 0020). They are optional for authors: when a **contract-complete** theme (level 1) leaves one out, core adds it with the default below, derived from the required tokens. So every complete theme, including 0.1.0 themes, AI-made themes and `themeFromColor` output, compiles to every `--tg-*` variable listed here, and apps may read them without a fallback. Incomplete themes (fragments, partial overrides) get nothing added.

A theme that sets one of them must use the listed `$type` (validator: `INVALID_TYPE`, a warning, an error with `strict`); text transforms take `none`, `uppercase`, `lowercase` or `capitalize`. The list lives in code as `DERIVED_TOKENS` (`@themegraft/core`).

| Group      | Token (`$type`) → default                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Typography | `font.weight.medium` (fontWeight) → `500`; `font.weight.heading` → `{font.weight.bold}`; `font.lineHeight.heading` (number) → `1.2`; `font.tracking.heading` (string) → `normal`; `font.label.transform` (string) → `uppercase`; `font.label.tracking` (string) → `0.06em`; `font.label.weight` → `{font.weight.medium}`. Labels are eyebrows, table headers and nav sections. |
| Shape      | `radius.full` → `9999px`; `border.width.thin` → `1px`; `border.width.thick` → `2px`                                                                                                                                                                                                                                                                                            |
| Focus      | `focus.width` → `2px`; `focus.offset` → `2px` (outline of focused controls)                                                                                                                                                                                                                                                                                                    |
| Density    | `control.height` → `2.5rem`; `control.heightSm` → `2rem` (buttons, inputs, nav items)                                                                                                                                                                                                                                                                                          |
| Input      | `input.background` → `{color.surface}`; `input.foreground` → `{color.surfaceForeground}`; `input.border` → `{color.border}`; `input.borderWidth` → `{border.width.thin}`; `input.borderBottomWidth` → `{input.borderWidth}`; `input.radius` → `{radius.md}`; `input.paddingX` → `{space.3}`; `input.shadow` → none                                                             |
| Button     | `button.radius` → `{radius.md}`; `button.paddingX` → `{space.4}`; `button.borderWidth` → `{border.width.thin}`; `button.fontWeight` → `{font.weight.medium}`; `button.textTransform` → `none`; `button.tracking` → `normal`; `button.shadow` → `{shadow.sm}`                                                                                                                   |
| Card       | `card.background` → `{color.surface}`; `card.border` → `{color.border}`; `card.borderWidth` → `{border.width.thin}`; `card.radius` → `{radius.lg}`; `card.shadow` → `{shadow.sm}`; `card.padding` → `{space.4}`; `card.blur` → `0px` (backdrop blur)                                                                                                                           |
| Badge      | `badge.radius` → `{radius.full}`; `badge.textTransform` → `none`; `badge.fontWeight` → `{font.weight.medium}`                                                                                                                                                                                                                                                                  |
| Table      | `table.headerBackground` → `{color.muted}`; `table.stripe` → `{color.surface}` (even rows); `table.cellPaddingX` → `{space.4}`; `table.cellPaddingY` → `{space.3}`                                                                                                                                                                                                             |
| Navigation | `nav.itemRadius` → `{radius.md}`; `nav.activeBackground` → `{color.surface}`; `nav.activeForeground` → `{color.surfaceForeground}`; `nav.activeIndicator` → `{color.primary}` (bar on the active item)                                                                                                                                                                         |
| Shell      | `nav.width` → `16rem`; `nav.background` → `{color.surface}`; `nav.foreground` → `{color.surfaceForeground}`; `nav.mutedForeground` → `{color.mutedForeground}`; `nav.border` → `{color.border}`; `nav.hoverBackground` → `{color.muted}`; `nav.itemHeight` → `{control.heightSm}`; `nav.itemPaddingX` → `{space.3}` (sidebar / app shell, ADR 0021)                            |

**Computed colours** (ADR 0021, `DERIVED_COLORS`): a contract-complete theme that leaves them out gets them computed from its resolved colours, mode by mode, every foreground at WCAG AA on its background. A theme may set any of them (`$type: color`), and overrides can target them.

| Token                                                  | Default                                                                                                                                                                                                   |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `color.info`, `color.infoForeground`                   | `{color.primary}`, `{color.primaryForeground}` (black or white when the theme sets its own `color.info`)                                                                                                  |
| `color.secondaryFill`, `color.secondaryFillForeground` | `{color.muted}`; `{color.foreground}` moved to AA (less prominent fills, secondary buttons)                                                                                                               |
| `color.{success,warning,danger,info}Subtle`            | the status colour mixed into `color.surface` (12% light, 20% dark); only when the status colour exists                                                                                                    |
| `color.{success,warning,danger,info}SubtleForeground`  | the status colour moved to AA on its subtle fill (soft badges, alerts)                                                                                                                                    |
| `color.surface2`, `color.surface3`                     | `color.surface` 3.5% / 7% toward `color.foreground` (6% / 12% in dark)                                                                                                                                    |
| `color.text2`, `color.text3`                           | text levels: `color.foreground` 30% toward the background, and `color.mutedForeground`, both AA on background, surface and surface 2                                                                      |
| `color.inverseSurface`, `color.inverseForeground`      | `{color.foreground}`, `{color.background}` (tooltips, toasts, dark sidebars)                                                                                                                              |
| `color.chart.1` … `color.chart.8`                      | categorical chart colours from `color.primary` (golden-angle hues), each at least 3:1 on `color.surface`, neighbours distinct (ADR 0024)                                                                  |
| `color.protanDeutan.*`, `color.tritan.*`               | colour-vision variants: `success`, `danger`, `warning` (+ `Foreground`, `Subtle`, `SubtleForeground`) re-hued so they stay distinct for that vision, AA with their text; `chart.1…8` reordered (ADR 0024) |

Styles are combinations of these tokens, not keywords:

| Look             | Tokens                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Outlined input   | `input.borderWidth: 1px` (default)                                                                           |
| Filled input     | `input.background: {color.muted}`, `input.borderWidth: 0px` (or a border the colour of the fill)             |
| Underlined input | `input.borderWidth: 0px`, `input.borderBottomWidth: 2px`, `input.background: #00000000`, `input.radius: 0px` |
| Flat card        | `card.shadow` with a transparent layer (no shadow)                                                           |
| Bordered card    | defaults                                                                                                     |
| Elevated card    | `card.borderWidth: 0px`, `card.shadow: {shadow.md}`                                                          |
| Glass card       | translucent `card.background` (`#rrggbbaa`), `card.blur: 16px`                                               |
| Pill buttons     | `button.radius: {radius.full}`                                                                               |
| Dense            | `control.height: 2rem`, `table.cellPaddingY: {space.2}`, `card.padding: {space.4}`                           |

Example: `color.primary` → `--tg-color-primary`; `font.family.body` → `--tg-font-family-body`.

## 2b. Customization axes (runtime, optional)

A theme is the starting point; each part of the look can then be switched on its own, at runtime, without another theme (ADR 0021). An axis is an attribute on `<html>` or any element, and a preset rewrites only the variables of its part, in terms of the active theme's variables:

| Axis (`data-tg-…`) | Presets                                 | Variables it sets                                                                                                                                           |
| ------------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `density`          | compact, comfortable, spacious          | `control.*`, `input.paddingX`, `button.paddingX`, `card.padding`, `table.cellPadding*`, `nav.item*`                                                         |
| `radius`           | sharp, subtle, rounded, round           | `radius.sm/md/lg` and the button, input, card and nav item radii                                                                                            |
| `font`             | system, serif, editorial, mono, legible | `font.family.heading` (and `font.family.body` for system and serif)                                                                                         |
| `button`           | rounded, pill, square, caps             | `button.radius`, `button.textTransform`, `button.tracking` (caps: `button.fontWeight`)                                                                      |
| `input`            | outlined, filled, underlined            | `input.background/foreground/border/borderWidth/borderBottomWidth/radius/shadow`                                                                            |
| `card`             | bordered, flat, elevated, glass         | `card.background/border/borderWidth/shadow/blur`                                                                                                            |
| `nav`              | surface, tinted, inverse, brand, custom | the shell colours: `nav.background/foreground/mutedForeground/border/hoverBackground/active*`; `custom` reads `--tg-nav-custom-*` (`setNavColor`, ADR 0024) |
| `badge`            | pill, rounded, caps                     | `badge.radius`, `badge.textTransform` (caps: `badge.fontWeight`)                                                                                            |
| `table`            | plain, headed, striped                  | `table.headerBackground`, `table.stripe`                                                                                                                    |
| `vision`           | default, protan-deutan, tritan          | `color.{success,danger,warning}` with their foregrounds and subtle fills, `color.chart.1…8` (ADR 0024)                                                      |
| `text`             | sm, md, lg, xl                          | `font.scale` (every `font.size.*` compiles to `calc(size * var(--tg-font-scale, 1))`)                                                                       |
| `spacing`          | normal, relaxed                         | `font.tracking.body`, `font.wordSpacing`, `space.paragraph` (relaxed: `font.lineHeight.body`)                                                               |
| `shadow`           | none, soft, strong                      | `shadow.sm/md`, `button.shadow`, `card.shadow`                                                                                                              |
| `border`           | none, hairline, strong                  | `border.width.*`, card and button border widths (strong: `color.border`, input/card/nav borders)                                                            |
| `focus`            | subtle, ring, bold                      | `focus.width`, `focus.offset`                                                                                                                               |
| `motion`           | full, reduced, none, system             | `motion.scale` (every `motion.duration.*` compiles to `calc(duration * var(--tg-motion-scale, 1))`)                                                         |
| `contrast`         | standard, more, system                  | more: `color.mutedForeground/text2/text3/border`, `input.border`, solid `card.*`, `focus.*`                                                                 |

`font` also has `legible` (Atkinson Hyperlegible, then the system sans-serif stack; the app loads the font). `system` (motion, contrast) applies the `none` / `more` preset while `prefers-reduced-motion: reduce` / `prefers-contrast: more` matches, with no JavaScript. `contrast` comes last, so it wins over the part axes. `axes.css` also removes glass blur and translucency under `prefers-reduced-transparency: reduce` and `forced-colors: active`, and keeps a `Highlight` focus ring under forced colours (ADR 0022).

Optional tokens of these axes, with defaults for any complete theme: `font.scale` (1), `motion.scale` (1), `font.tracking.body` and `font.wordSpacing` (`normal`), `space.paragraph` (`{space.4}`), and the computed colours `color.selection`, `color.selectionForeground` (AA on selection), `color.scrollbarThumb` and `color.scrollbarTrack` (3:1).

No attribute means the theme's own look. Preset rules weigh (0,3,0), so an axis wins over a compiled theme in any mode, and they also apply to nested theme scopes that do not set the axis themselves. Load `@themegraft/core/axes.css` (or let the runtime inject it); `runtime.setAxis(axis, preset)` applies and persists a choice (`tg:axes`), `antiFlashSnippet({ axes: true })` restores it before first paint. The presets are `AXES` in `@themegraft/core`. Renaming an axis or preset is a breaking change; adding one is not.

## 3. App side

An app is **ThemeGraft-ready** when its styles read the variables instead of hard-coded values:

```css
.card {
  padding: var(--tg-card-padding);
  background: var(--tg-card-background);
  color: var(--tg-color-surface-foreground);
  border: var(--tg-card-border-width) solid var(--tg-card-border);
  border-radius: var(--tg-card-radius);
  box-shadow: var(--tg-card-shadow);
}
```

and the page loads one theme CSS file (or all) and sets `data-tg-theme` / `data-tg-mode` (via runtime or static HTML).

## 4. Compatibility levels

| Level                              | Meaning                                                                                                                  | How to claim                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| **L0 — Compatible CSS**            | Theme compiles and applies; app may use any subset of tokens.                                                            | Validates against schema.                                  |
| **L1 — Contract complete (theme)** | Theme defines every required token in all declared modes.                                                                | `validate` reports no missing-required errors.             |
| **L2 — Accessible (theme)**        | L1 + text/background pairs listed in the contract meet WCAG 2.2 AA (4.5:1 body, 3:1 large/UI).                           | contrast check passes (planned validator rule; v0.2 tool). |
| **L3 — Themable app**              | App's own components use only `--tg-*` for color, radius, font, spacing; no hard-coded brand values in component styles. | self-declared; checked by Inspector in a later phase.      |

Official themes target L2.

Contrast pairs checked for L2, in every declared mode (`CONTRAST_PAIRS` in `@themegraft/core`):

| Foreground                | Background         | Minimum |
| ------------------------- | ------------------ | ------- |
| `color.foreground`        | `color.background` | 4.5:1   |
| `color.surfaceForeground` | `color.surface`    | 4.5:1   |
| `color.mutedForeground`   | `color.muted`      | 4.5:1   |
| `color.mutedForeground`   | `color.background` | 4.5:1   |
| `color.primaryForeground` | `color.primary`    | 4.5:1   |
| `color.dangerForeground`  | `color.danger`     | 4.5:1   |
| `color.focusRing`         | `color.background` | 3:1     |

`color.border` is decorative and not checked. In v0.1 the official themes are checked by a unit test; a validator rule arrives with the v0.2 contrast tool.

## 5. Stability and versioning

- `contract` field = contract version the theme targets. Core validates against it and reports a clear error when unsupported.
- Adding optional tokens is a minor contract change. Renaming/removing a required token is a major change after 1.0; before 1.0 it is allowed with a changeset note and migration line in docs.
- Deprecated tokens use DTCG `$deprecated` and compile as usual; validator emits a warning.

## 6. Fonts and optional tokens of the official themes

Fonts are data: a theme names a font stack, it does not load fonts. The official themes name open-license families (all SIL OFL 1.1, available on Google Fonts and as self-hostable files) and always end each stack in system fonts, so they render without any download:

| Theme        | Heading             | Body              | Mono           |
| ------------ | ------------------- | ----------------- | -------------- |
| `minimal`    | Geist               | Geist             | Geist Mono     |
| `enterprise` | IBM Plex Sans       | IBM Plex Sans     | IBM Plex Mono  |
| `midnight`   | Space Grotesk       | Manrope           | JetBrains Mono |
| `ember`      | Fraunces            | Instrument Sans   | IBM Plex Mono  |
| `prism`      | Plus Jakarta Sans   | Plus Jakarta Sans | Fira Code      |
| `grove`      | Bricolage Grotesque | DM Sans           | DM Mono        |

The playground, examples and docs site load these families from Google Fonts; an app picks its own loading strategy (self-hosting is recommended for privacy and offline use).

Each official theme also sets the personality tokens of §2a, so switching theme changes more than colour:

| Theme        | Personality                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `minimal`    | Airy and quiet: hairline outlined inputs, flat cards with generous padding, sentence-case labels, square-ish badges, no shadows on controls.    |
| `enterprise` | Dense and exact: 2rem controls, 2–4px corners, outlined inputs, flat bordered cards, uppercase labels and badges, striped compact tables.       |
| `midnight`   | Glass: translucent blurred cards with a luminous edge, filled translucent inputs, wide-tracked uppercase labels, teal-tinted active navigation. |
| `ember`      | Editorial: Fraunces headings, filled inputs with an underline, borderless elevated cards with 32px padding, uppercase letter-spaced buttons.    |
| `prism`      | Playful: pill buttons with a violet glow, pill navigation filled with the primary, chunky filled inputs, borderless elevated 24px cards.        |
| `grove`      | Organic: underlined inputs on transparent fields, 24px-round bordered cards, soft rounded buttons, pill navigation tinted green.                |

Besides the required tokens, the official themes define these **optional** tokens. Apps that use them should give a contract fallback, e.g. `var(--tg-color-success, var(--tg-color-primary))`:

| Token                                      | Use                                             |
| ------------------------------------------ | ----------------------------------------------- |
| `color.accent`                             | secondary accent (charts, highlights)           |
| `color.success`, `color.successForeground` | positive status (AA as text on `color.surface`) |
| `color.warning`, `color.warningForeground` | pending status (AA as text on `color.surface`)  |
| `shadow.lg`                                | floating layers, app frames                     |
| `font.size.xl`, `font.size.2xl`            | page titles, KPI figures                        |

## 7. Open questions

- Typography composite tokens (DTCG `typography` type) vs flat font tokens — v0.1 uses flat tokens; composites may compile to multiple variables later.
- Density (compact/comfortable) as a mode-like axis; today a theme sets its density with `control.height` and paddings, and an override can change it.
