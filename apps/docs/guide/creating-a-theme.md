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

## Give it a personality

Colours and fonts are half of a theme. The [personality tokens](./contract#_2a-personality-tokens-optional) decide the shape of the app: input style, card style, button shape, density, label case. Set only what makes your theme yours; the rest gets a default derived from your other tokens.

```json
"control": { "$type": "dimension", "height": { "$value": "2rem" } },
"input": {
  "borderWidth": { "$type": "dimension", "$value": "0px" },
  "borderBottomWidth": { "$type": "dimension", "$value": "2px" },
  "background": { "$type": "color", "$value": "#00000000" },
  "radius": { "$type": "dimension", "$value": "0px" }
},
"card": {
  "borderWidth": { "$type": "dimension", "$value": "0px" },
  "shadow": { "$type": "shadow", "$value": "{shadow.md}" },
  "padding": { "$type": "dimension", "$value": "{space.6}" }
},
"button": { "radius": { "$type": "dimension", "$value": "{radius.full}" } }
```

That is a dense theme with underlined inputs, borderless elevated cards and pill buttons. The six official themes are worked examples: open one in the [playground](./playground) and switch between them to see what each token does.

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
- [ ] Personality tokens you set have their contract `$type` (`strict` turns a wrong one into an error).
