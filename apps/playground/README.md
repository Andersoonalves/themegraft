# ThemeGraft playground

A static page to try ThemeGraft: switch the official themes and light/dark, see a dashboard-like
component gallery styled only with `var(--tg-*)`, paste or edit a theme JSON with live validation
and preview, and download the compiled CSS. Everything goes through the public API of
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

The edited theme is previewed as a scope on the gallery (its CSS is compiled in the browser under
the id `playground-preview`), so the rest of the page keeps the selected official theme. The
downloaded CSS uses the theme's own id.

For framework usage see [`examples/vanilla`](../../examples/vanilla) and
[`examples/angular`](../../examples/angular).
