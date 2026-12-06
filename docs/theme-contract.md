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

Component tokens (`component.card.*`, `component.button.*`, …) are optional and reference semantic tokens. A theme may add any extra tokens; apps may rely only on those listed above.

Example: `color.primary` → `--tg-color-primary`; `font.family.body` → `--tg-font-family-body`.

## 3. App side

An app is **ThemeGraft-ready** when its styles read the variables instead of hard-coded values:

```css
.card {
  background: var(--tg-color-surface);
  color: var(--tg-color-surface-foreground);
  border: 1px solid var(--tg-color-border);
  border-radius: var(--tg-radius-md);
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

Besides the required tokens, the official themes define these **optional** tokens. Apps that use them should give a contract fallback, e.g. `var(--tg-color-success, var(--tg-color-primary))`:

| Token                                              | Use                                             |
| -------------------------------------------------- | ----------------------------------------------- |
| `color.accent`                                     | secondary accent (charts, highlights)           |
| `color.success`, `color.successForeground`         | positive status (AA as text on `color.surface`) |
| `color.warning`, `color.warningForeground`         | pending status (AA as text on `color.surface`)  |
| `shadow.lg`                                        | floating layers, app frames                     |
| `font.size.xl`, `font.size.2xl`                    | page titles, KPI figures                        |
| `font.weight.medium`                               | labels, buttons                                 |
| `font.tracking.heading` (`string`, e.g. `-0.02em`) | heading letter-spacing                          |

## 7. Open questions

- Exact component token set (card, button, input, table, nav) — start with none, add when a real example needs them.
- Typography composite tokens (DTCG `typography` type) vs flat font tokens — v0.1 uses flat tokens; composites may compile to multiple variables later.
- Density (compact/comfortable) as a mode-like axis or as ordinary override themes.
