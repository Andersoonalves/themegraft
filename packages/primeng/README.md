# @themegraft/primeng

[ThemeGraft](https://github.com/Andersoonalves/themegraft) for PrimeNG: a styled-mode preset whose design tokens read the ThemeGraft `--tg-*` tokens, so stock PrimeNG components follow the active theme and mode live. Pre-alpha.

```sh
npm install @themegraft/core @themegraft/primeng primeng @primeuix/themes
```

```ts
import { providePrimeNG } from 'primeng/config';
import { THEMEGRAFT_DARK_MODE_SELECTOR, ThemeGraftPreset } from '@themegraft/primeng';

providePrimeNG({
  theme: { preset: ThemeGraftPreset, options: { darkModeSelector: THEMEGRAFT_DARK_MODE_SELECTOR } },
});
```

- `ThemeGraftPreset` is Aura; `withThemeGraft(base)` works with any PrimeUIX preset; `themeGraftTokens(base)` gives only the overrides.
- Peer `@primeuix/themes` `^2.0.3` (PrimeNG 20 and 21, MIT; tested with 21). **PrimeNG 22 and `@primeuix/themes` 3 are under the commercial PrimeUI License** and are outside the supported range. This package is MIT and bundles no PrimeUI code.
- Scoped themes do not reach PrimeNG components (PrimeNG declares its variables on `:root`).
- Guide: [PrimeNG](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/primeng.md).

## License

MIT
