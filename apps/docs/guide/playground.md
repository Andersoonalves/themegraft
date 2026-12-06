# Playground

The playground (`apps/playground` in the repository) is a static page to try ThemeGraft:

- switch the official themes and light / dark / system;
- see a dashboard-like gallery (navbar, sidebar, alerts, cards, badges, form fields, buttons, a table) styled only with `var(--tg-*)`;
- paste or edit a theme JSON and read the validation errors as you type;
- preview a valid theme live on the gallery (as a scope; the rest of the page keeps the selected theme);
- download the compiled CSS of the edited theme.
- generate a theme from an image or a website (see below).

It is not hosted yet. Run it locally:

```sh
pnpm install                      # also builds core and extract
pnpm --filter playground dev      # http://localhost:5173
```

Everything goes through the public API of `@themegraft/core`: `validateTheme`, `resolveTheme`, `compileCss`, `createRuntime` and `antiFlashSnippet`. An edited theme may `extends` the official ones.

## Generate from image or website

Drop or choose an image (PNG, JPEG or WebP): it is decoded in your browser and never uploaded. Or type a website address: the dev server (`pnpm --filter playground dev`) or the preview server (`pnpm --filter playground preview`) opens it in headless Chromium with `@themegraft/extract` (run `npx playwright install chromium` once). The static build has no server, so the panel shows the command line to use instead: `npx themegraft extract <url> -o theme.json`.

The generated theme opens in the editor and previews on the gallery. The panel shows the key colours, the contrast fixes and the full report (source and confidence of every value), with Download JSON and Download CSS. See [Theme from a website or image](./extract) for how extraction works and its limits.
