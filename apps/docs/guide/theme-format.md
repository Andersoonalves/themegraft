# Theme format

A theme is a [W3C Design Tokens (DTCG) 2025.10](https://www.designtokens.org/) JSON file. ThemeGraft's own data lives in `$extensions["dev.themegraft"]`, which other DTCG tools ignore. The format and its decisions are recorded in ADR 0001 and ADR 0013 in the repository.

## A complete small theme

```json
{
  "$schema": "https://themegraft.dev/schema/theme-0.1.json",
  "$extensions": {
    "dev.themegraft": {
      "contract": "0.1",
      "id": "harbor",
      "name": "Harbor",
      "version": "1.0.0",
      "license": "MIT",
      "modes": ["light", "dark"],
      "defaultMode": "light"
    }
  },
  "color": {
    "$type": "color",
    "teal": {
      "400": { "$value": "#2dd4bf" },
      "700": { "$value": "#0f766e" }
    },
    "background": {
      "$value": "#ffffff",
      "$extensions": { "dev.themegraft": { "mode": { "dark": "#0b1416" } } }
    },
    "primary": {
      "$value": "{color.teal.700}",
      "$extensions": { "dev.themegraft": { "mode": { "dark": "{color.teal.400}" } } }
    }
  },
  "radius": {
    "$type": "dimension",
    "md": { "$value": "8px" }
  },
  "motion": {
    "easing": { "standard": { "$type": "cubicBezier", "$value": [0.2, 0, 0, 1] } }
  }
}
```

It compiles to:

```css
[data-tg-theme='harbor'] {
  color-scheme: light;
  --tg-color-teal-400: #2dd4bf;
  --tg-color-teal-700: #0f766e;
  --tg-color-background: #ffffff;
  --tg-color-primary: #0f766e;
  --tg-radius-md: 8px;
  --tg-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1);
}

[data-tg-theme='harbor'][data-tg-mode='dark'] {
  color-scheme: dark;
  --tg-color-background: #0b1416;
  --tg-color-primary: #2dd4bf;
}
```

This theme is valid, but it is not **contract complete**: `validateTheme` warns about every [required token](./contract) it lacks.

## Metadata: `$extensions["dev.themegraft"]`

| Field                                      | Required | Rule                                                                                       |
| ------------------------------------------ | -------- | ------------------------------------------------------------------------------------------ |
| `contract`                                 | yes      | Contract version the theme targets. This core supports `"0.1"`.                            |
| `id`                                       | yes      | Lowercase letters, digits and dashes (`my-theme`). Used in `data-tg-theme`.                |
| `name`                                     | yes      | Display name.                                                                              |
| `version`                                  | yes      | Semver, e.g. `1.0.0`.                                                                      |
| `modes`                                    | yes      | Non-empty list of `light` and/or `dark`.                                                   |
| `defaultMode`                              | no       | One of `modes`. Default: `light` if declared, else the first mode.                         |
| `extends`                                  | no       | Ids of base themes, lowest precedence first. See [composition](./modes-composition-scope). |
| `license`, `author`, `description`, `tags` | no       | Free text (tags: list of strings).                                                         |

## Tokens and groups

- A **token** is an object with `$value`. Anything else that is an object is a **group**.
- `$type` can sit on a token or on a group; tokens inherit it from the nearest group. A token that only aliases another one may omit it.
- Names may contain letters, digits, `-` and `_`. The CSS variable is `--tg-` plus the path with dashes, camelCase turned to kebab-case: `color.surfaceForeground` → `--tg-color-surface-foreground`, `space.1` → `--tg-space-1`.
- `$description` is kept; `$deprecated` (boolean or message) compiles normally and produces a `DEPRECATED_TOKEN` warning.

## Supported types (v0.1)

| `$type`       | String form                      | DTCG object form                                                          | CSS output                      |
| ------------- | -------------------------------- | ------------------------------------------------------------------------- | ------------------------------- |
| `color`       | `"#1a2b3c"`, `#rgb`, `#rrggbbaa` | `{ "colorSpace": "srgb", "components": [r, g, b], "alpha"?: a }` (0–1)    | hex, or `color(srgb r g b / a)` |
| `dimension`   | `"16px"`, `"1.5rem"`             | `{ "value": 16, "unit": "px" }`                                           | `16px`                          |
| `fontFamily`  | `"Inter"`                        | `["Inter", "system-ui", "sans-serif"]`                                    | names with spaces are quoted    |
| `fontWeight`  | `"bold"`, `"semi-bold"`, …       | `700` (1–1000)                                                            | number                          |
| `duration`    | `"150ms"`, `"0.2s"`              | `{ "value": 150, "unit": "ms" }`                                          | `150ms`                         |
| `cubicBezier` | —                                | `[x1, y1, x2, y2]`, x values between 0 and 1                              | `cubic-bezier(…)`               |
| `number`      | —                                | `1.5`                                                                     | `1.5`                           |
| `shadow`      | —                                | `{ "color", "offsetX", "offsetY", "blur", "spread", "inset"? }` or a list | `0px 1px 2px 0px #0000001a`     |
| `string`      | any text                         | —                                                                         | as is                           |

Other DTCG types (`gradient`, `typography`, `border`, …) are rejected with `INVALID_TYPE`. Strings may not contain `; { } < >`, backslashes, line breaks, an unclosed quote or a `/*` comment opener, so a theme cannot break out of the generated CSS. Two token paths that would compile to the same variable (`color.primaryForeground` and `color.primary.foreground`) are rejected with `INVALID_VALUE`.

## Aliases

`"{color.teal.700}"` references another token by path. Aliases may chain, may appear in mode values and inside shadow fields, and are resolved **after** composition, so an override of a base color flows into every token that references it. Unknown targets are `UNRESOLVED_REFERENCE`, loops are `CIRCULAR_REFERENCE`, and referencing a token of another type is `INVALID_TYPE`.

## Mode values

`$extensions["dev.themegraft"].mode.<mode>` on a token replaces its value in that mode; modes without their own value use `$value`. Only the theme's declared `modes` are allowed (`UNKNOWN_MODE` otherwise).

## Validation errors

`validateTheme` never throws; it returns every issue with a `code`, a `path` and a `message`:

| Code                     | When                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `INVALID_TYPE`           | Unsupported `$type`, a token with no type, or an alias to a token of another type.              |
| `INVALID_VALUE`          | A value does not match its type, a bad name or metadata field, an override of an unknown token. |
| `UNRESOLVED_REFERENCE`   | An alias or an `extends` id that does not exist.                                                |
| `CIRCULAR_REFERENCE`     | Aliases or `extends` that loop.                                                                 |
| `MISSING_EXTENSION`      | No `dev.themegraft` metadata, or a required field missing.                                      |
| `UNSUPPORTED_CONTRACT`   | A `contract` version this core does not know.                                                   |
| `MISSING_REQUIRED_TOKEN` | A contract token is missing (warning; error with `strict: true`).                               |
| `UNKNOWN_MODE`           | A mode other than `light`/`dark`, or a mode value the theme does not declare.                   |
| `DEPRECATED_TOKEN`       | Warning for tokens with `$deprecated`.                                                          |

Example message: `UNRESOLVED_REFERENCE` at `color.primary`: `Reference "{color.nope}" does not match any token.`

## JSON Schema

`@themegraft/core/schema.json` (draft 2020-12) describes the file shape for editors and other tools. Value rules per type are checked by `validateTheme`, not by the schema.
