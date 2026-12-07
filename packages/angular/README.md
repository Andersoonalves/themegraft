# @themegraft/angular

[ThemeGraft](https://github.com/Andersoonalves/themegraft) adapter for Angular 20, 21 and 22: a provider, a signal-based service, a scope directive and a ready-made theme picker. Pre-alpha.

```sh
npm install @themegraft/core @themegraft/angular
```

```ts
// app.config.ts
import { provideThemeGraft } from '@themegraft/angular';

export const appConfig = {
  providers: [
    provideThemeGraft({
      defaultTheme: 'minimal',
      defaultMode: 'system',
      themes: ['minimal', 'midnight'],
    }),
  ],
};
```

```ts
import { ThemeGraftService } from '@themegraft/angular';
const tg = inject(ThemeGraftService);
tg.setTheme('midnight'); // tg.theme(), tg.mode() are signals
```

Add `<themegraft-theme-picker />` (`ThemeGraftPickerComponent`) to let your users pick the theme, light/dark/system and, with `'custom'` in `themes`, a brand colour of their own.

Use the `tgScope` directive to show a part of the page in another theme. Server rendering is safe: storage and `matchMedia` are never touched on the server.

Load a compiled theme CSS file (see `@themegraft/core`) and put the anti-flash snippet in `<head>`. Full guide: [Angular adapter](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/getting-started.md).

## License

MIT
