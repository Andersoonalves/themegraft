# Modes, composition and scope

## Modes

A theme declares `modes` (`light`, `dark` or both). Each token has a base `$value` and optional per-mode values. The compiled CSS has one full block for the theme's `defaultMode` and one block per other mode with **only the variables that differ**:

```css
[data-tg-theme='minimal'] {
  color-scheme: light; /* every variable */
}
[data-tg-theme='minimal'][data-tg-mode='dark'] {
  color-scheme: dark; /* only what changes */
}
```

At runtime the user picks `light`, `dark` or `system`. `system` follows `prefers-color-scheme` live; the runtime always writes the resolved value (`light` or `dark`) to `data-tg-mode`.

```js
runtime.setMode('system');
runtime.getMode(); // 'system' (the choice)
runtime.getResolvedMode(); // 'dark' (what is applied)
runtime.toggleMode(); // switches to the opposite of what is applied, as an explicit choice
```

## Composition

`resolveTheme` (and `validateTheme`) build a theme from layers, lowest precedence first:

1. themes listed in `extends`, in order (a later one wins over an earlier one);
2. the theme's own tokens;
3. `overrides` passed in the options.

A token from a higher layer replaces the lower one in every mode. Aliases are resolved **after** merging, so overriding a palette entry changes every token that points at it.

```ts
import { compileCss, resolveTheme } from '@themegraft/core';

// child.json: "extends": ["minimal"], defines a few tokens of its own
const resolved = resolveTheme(child, {
  themes: [minimal], // themes that `extends` may name, matched by id
  overrides: {
    'color.blue.600': '#7c3aed', // every mode; flows into color.primary through its alias
    'color.background': { dark: '#000000' }, // only the dark mode
  },
});
const css = compileCss(resolved);
```

Overriding a token the theme does not have is an error. Use overrides for per-tenant or per-user branding computed at build time or on the server; the result is ordinary static CSS.

## Scope

Custom properties inherit, so a subtree can use another theme by carrying its own attributes. Load that theme's CSS too, then:

```js
runtime.applyScope(document.querySelector('#sidebar'), 'enterprise'); // follows the page mode
runtime.applyScope(document.querySelector('#preview'), 'midnight', 'dark'); // fixed mode
runtime.removeScope(document.querySelector('#sidebar'));
```

In Angular, use the directive: `<section tgScope="enterprise">` or `<section [tgScope]="id" tgScopeMode="dark">`.

The runtime writes both attributes on the scope element; theme and mode on different elements are not supported in v0.1.
