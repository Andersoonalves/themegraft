# Playground

The playground (`apps/playground` in the repository) is a static page to try ThemeGraft:

- switch the official themes and light / dark / system;
- see a dashboard-like gallery (navbar, sidebar, alerts, cards, badges, form fields, buttons, a table) styled only with `var(--tg-*)`;
- paste or edit a theme JSON and read the validation errors as you type;
- preview a valid theme live on the gallery (as a scope; the rest of the page keeps the selected theme);
- download the compiled CSS of the edited theme.

It is not hosted yet. Run it locally:

```sh
pnpm install
pnpm --filter @themegraft/core build
pnpm --filter playground dev      # http://localhost:5173
```

Everything goes through the public API of `@themegraft/core`: `validateTheme`, `resolveTheme`, `compileCss`, `createRuntime` and `antiFlashSnippet`. An edited theme may `extends` the official ones.
