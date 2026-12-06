# Creating a theme

## 1. Start from an official theme

Copy one of the official themes from the repository's `themes/` folder (`minimal`, `enterprise`, `midnight`, `ember`, `prism` or `grove`). They are contract complete (every required token, light and dark) and pass WCAG 2.2 AA on the contract's contrast pairs, so you start from something valid.

Change the metadata first:

```json
"$extensions": {
  "dev.themegraft": {
    "contract": "0.1",
    "id": "acme",
    "name": "Acme",
    "version": "0.1.0",
    "modes": ["light", "dark"]
  }
}
```

## 2. Change primitives, keep semantics

The official themes define a small palette (`color.gray.*`, `color.blue.*`, …) and point the semantic tokens at it with aliases (`color.primary` → `{color.blue.600}`). Changing a palette entry changes every token that references it. Keep the semantic names: apps rely only on the [contract tokens](./contract).

Put dark values next to the light ones:

```json
"primary": {
  "$value": "{color.blue.600}",
  "$extensions": { "dev.themegraft": { "mode": { "dark": "{color.blue.400}" } } }
}
```

## 3. Or extend instead of copying

A theme can list base themes in `extends` and only define what differs. The base themes must be passed to `validateTheme`/`resolveTheme` in `themes` (see [composition](./modes-composition-scope)).

```json
"$extensions": {
  "dev.themegraft": {
    "contract": "0.1",
    "id": "acme",
    "name": "Acme",
    "version": "0.1.0",
    "modes": ["light", "dark"],
    "extends": ["minimal"]
  }
},
"color": { "blue": { "600": { "$type": "color", "$value": "#7c3aed" } } }
```

## 4. Validate and compile

```ts
import { compileCss, resolveTheme, validateTheme } from '@themegraft/core';

const result = validateTheme(acme, { strict: true, themes: [minimal] });
if (!result.ok) {
  for (const e of result.errors) console.error(`${e.code} at ${e.path}: ${e.message}`);
} else {
  const css = compileCss(resolveTheme(result.theme, { themes: [minimal] }));
}
```

`strict: true` turns missing required tokens into errors, which is what "contract complete" (level 1) means.

The [playground](./playground) does the same in the browser: paste your JSON, read the errors, see the preview and download the CSS.

## 5. Check contrast

Level 2 of the contract asks that the [listed text/background pairs](./contract#_4-compatibility-levels) reach 4.5:1 (focus ring 3:1) in every mode. In v0.1 the official themes are checked by a unit test; a contrast rule in the validator is planned for v0.2. Until then, check your pairs with any WCAG contrast checker.

## Checklist

- [ ] `id` is unique and lowercase; `version` is semver.
- [ ] `validateTheme(theme, { strict: true })` returns `ok: true`.
- [ ] Every contract color has a sensible dark value (or the theme declares only one mode).
- [ ] Contrast pairs pass in light and dark.
- [ ] Fonts you name are loaded by the app (ThemeGraft only writes the `font-family` value).
