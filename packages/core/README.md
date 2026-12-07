# @themegraft/core

The engine of [ThemeGraft](https://github.com/Andersoonalves/themegraft): theme schema, validation, composition, CSS compiler, runtime and the anti-flash snippet. Pre-alpha.

```sh
npm install @themegraft/core
```

```js
import { compileCss, resolveTheme, validateTheme } from '@themegraft/core';

const result = validateTheme(JSON.parse(themeJson)); // { ok, errors: [{ code, path, message }] }
if (result.ok) css = compileCss(resolveTheme(result.theme)); // :root { --tg-color-primary: ...; }
```

```js
import { createRuntime } from '@themegraft/core/runtime'; // switch theme and light/dark with no reload
import { antiFlashSnippet } from '@themegraft/core/snippet'; // inline in <head> to avoid a flash
import { themeFromColor } from '@themegraft/core'; // a full AA theme from one brand colour
import '@themegraft/core/picker'; // <tg-theme-picker>: users pick theme, mode and brand colour
```

- No browser API is touched at import or on the server.
- Themes are DTCG design tokens plus a small `dev.themegraft` extension; the JSON schema is exported as `@themegraft/core/schema.json`.
- Guides: [let users personalize the theme](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/personalize.md), [getting started](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/getting-started.md), [theme contract](https://github.com/Andersoonalves/themegraft/blob/main/docs/theme-contract.md).

## License

MIT
