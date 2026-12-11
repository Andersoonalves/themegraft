# SSR and no flash

A theme switcher that reads the saved choice after the app starts paints the wrong theme first. ThemeGraft avoids that with three rules (ADR 0009 in the repository).

## 1. Static CSS, attributes only

All theme CSS is static and loaded up front. Choosing a theme only sets `data-tg-theme` and `data-tg-mode`, so nothing has to be generated before the page can paint.

## 2. An inline snippet in `<head>`

`antiFlashSnippet()` from `@themegraft/core/snippet` returns a small script (under 1 KB) that reads the stored choice (`tg:theme`, `tg:mode` in `localStorage`) and the system preference, and sets both attributes on `<html>` before the first paint:

```js
import { antiFlashSnippet } from '@themegraft/core/snippet';

const code = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['enterprise', 'midnight', 'minimal'],
});
// <script>${code}</script> as the first thing in <head>, before your stylesheets
```

- Use the **same options** as `createRuntime` / `provideThemeGraft`, so the snippet and the runtime agree.
- Stored values that are not known themes or modes are ignored.
- The output is stable for the same options: compute one CSP hash for it, or serve it as a file with a blocking `<script src>`.
- Without the snippet the page still works, but the first frame may show the default theme.
- `axes: true` (with the runtime's `defaultAxes`) also restores the [customized parts](./customize-parts) (`tg:axes`); load `@themegraft/core/axes.css` in `<head>` so their rules are there for the first paint.
- `urlParam: 'tg'` also paints the theme, mode and axes of a shared `?tg=tg1.…` link, with the same checks as `decodeSettings`. Use the same name as `createSettings({ urlParam })`. A link's brand colour is applied when the script runs, not before first paint.

## 3. Nothing browser-only on the server

`@themegraft/core` touches no browser global at import or call time. `createRuntime` without a document keeps state in memory and does nothing else, so it is safe to import during server rendering.

The Angular adapter creates the runtime with no environment and no storage on the server. The page-level attributes are left to the snippet; `[tgScope]` attributes are rendered on the server. If the server knows the user's choice (your own user record, or a cookie you read), pass it as `initialState` to `provideThemeGraft` (or `createSettings`): it is applied in memory during server rendering, so text bound to `theme()` or `mode()` matches the client, and stored in the browser on start. Render the `<html>` attributes from the same value to skip the snippet's work. See [Other tabs and other devices](./personalize#other-tabs-and-other-devices).

## Testing it

The repository's end-to-end tests check, for both examples, that `<html>` already has the stored theme when the parser inserts the page content, before any app script runs.
