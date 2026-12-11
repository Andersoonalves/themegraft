# ThemeGraft playground

A static page to try ThemeGraft, laid out like an app: the live preview on the left (a real
dashboard screen, then every component, form control, chart, type level and colour token, styled
only with `var(--tg-*)`) and every control in a column on the right (theme, light/dark, brand
colour and generator options, customization axes, generate from an image or website, the theme
JSON editor with live validation and CSS download, and the code to copy). The column is neutral
chrome with its own `--pg-*` variables, so trying an axis such as caps buttons or a mono typeface
changes only the preview. Below 1024 px the column becomes a bottom sheet behind a "Customize"
button. Everything goes through the public API of
`@themegraft/core` (`validateTheme`, `resolveTheme`, `compileCss`, `createRuntime`,
`antiFlashSnippet`).

```sh
pnpm install
pnpm --filter @themegraft/core build
pnpm --filter playground dev     # http://localhost:5173
pnpm --filter playground build   # static output in apps/playground/dist
```

To keep the playground (and the docs) running without a terminal, use `pnpm dev:up` from the repo
root: it serves http://localhost:5180/ under launchd (macOS), including the website-extraction
endpoint. See [CONTRIBUTING](../../CONTRIBUTING.md#run-the-playground-and-docs-locally).

Axis controls are generated from `AXES`, so a new axis in `@themegraft/core` shows up without
playground changes. Styles: `src/preview.css` (the preview, inside `@scope (.stage)`) and
`src/chrome.css` (the shell and the controls).

The edited theme is previewed as a scope on the gallery (its CSS is compiled in the browser under
the id `playground-preview`), so the rest of the page keeps the selected official theme. The
downloaded CSS uses the theme's own id.

For framework usage see [`examples/vanilla`](../../examples/vanilla) and
[`examples/angular`](../../examples/angular).
