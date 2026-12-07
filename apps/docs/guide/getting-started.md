# Getting started

## Install

```sh
npm i @themegraft/core                    # every project
npm i @themegraft/angular                 # Angular 20, 21 or 22 only
npm i -D @themegraft/cli                  # optional: themegraft validate | build | extract
```

The guides below were followed verbatim in fresh projects against the published 0.1.0 packages: plain Node and HTML for vanilla, and a new Angular 22 app (`ng new`) for Angular. The official themes are JSON files in the [`themes/`](https://github.com/Andersoonalves/themegraft/tree/main/themes) folder of the repository (copy the ones you want; they are not part of the npm packages).

## Try it from the repository

Requires Node 22.18+ or 24.11+ (Node 23 is not supported) and pnpm 10.

```sh
pnpm install
pnpm build                              # core, Angular adapter, examples, playground, these docs
pnpm --filter playground dev            # playground on http://localhost:5173
pnpm --filter example-vanilla dev       # plain HTML example
pnpm --filter example-angular start     # Angular example
```

The code on this page is included from those examples, which are covered by end-to-end tests, so it matches what actually runs.

## The idea in three steps

1. **Compile** each theme JSON to a static CSS file with `@themegraft/core` (at build time).
2. **Load** the CSS and put the anti-flash snippet in `<head>`.
3. **Switch** themes and modes with the runtime (or the Angular service). Your CSS reads `var(--tg-*)`.

## Vanilla (plain HTML)

### 1. Compile themes to CSS

A small Node script, run at build time:

```js
// build-themes.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { compileCss, resolveTheme, validateTheme } from '@themegraft/core';
import { antiFlashSnippet } from '@themegraft/core/snippet';

const ids = ['enterprise', 'midnight', 'minimal'];
mkdirSync('public/themes', { recursive: true });
for (const id of ids) {
  const result = validateTheme(JSON.parse(readFileSync(`themes/${id}.json`, 'utf8')));
  if (!result.ok) {
    for (const e of result.errors) console.error(`${id}: ${e.code} at ${e.path}: ${e.message}`);
    process.exit(1);
  }
  writeFileSync(`public/themes/${id}.css`, compileCss(resolveTheme(result.theme)));
}
// Same options as createRuntime below, so the first paint matches the runtime.
const snippet = antiFlashSnippet({ defaultTheme: 'minimal', defaultMode: 'system', themes: ids });
writeFileSync('public/themes/snippet.js', snippet);
```

In the repository, `tooling/scripts/build-theme-css.mjs` does the same for every file in `themes/`.

### 2. Load the CSS and the snippet

The vanilla example inlines the snippet with a tiny Vite plugin:

<<< ../../../examples/vanilla/vite.config.js

and its page loads every theme's CSS (all static, always present):

<<< ../../../examples/vanilla/index.html

Without a bundler, paste the snippet text inside a `<script>` in `<head>`, or load the generated `snippet.js` with a blocking `<script src>` before your stylesheets.

### 3. Switch with the runtime

<<< ../../../examples/vanilla/main.js

### 4. Style with the variables

```css
.card {
  background: var(--tg-color-surface);
  color: var(--tg-color-surface-foreground);
  border: 1px solid var(--tg-color-border);
  border-radius: var(--tg-radius-md);
  padding: var(--tg-space-4);
}
```

The variables your CSS can rely on are listed in the [theme contract](./contract).

## Angular

`@themegraft/angular` supports Angular 20, 21 and 22 (typecheck, library build and unit tests run against all three in CI; the example app uses 22). Generate the theme CSS and the snippet as in step 1, put them in `public/`, then:

### `index.html`

<<< ../../../examples/angular/src/index.html

### Bootstrap

<<< ../../../examples/angular/src/main.ts

### A component

<<< ../../../examples/angular/src/app/app.ts

The options given to `provideThemeGraft` must match the options the snippet was generated with. See the [Angular API](/reference/angular) and [SSR and no flash](./ssr-and-no-flash).

## Next steps

- [Theme format](./theme-format) and [Creating a theme](./creating-a-theme)
- [Modes, composition and scope](./modes-composition-scope)
- Try themes and see validation errors live in the [playground](./playground)
