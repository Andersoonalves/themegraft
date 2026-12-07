# @themegraft/material

[ThemeGraft](https://github.com/Andersoonalves/themegraft) for Angular Material (M3, versions 21 and 22): defines every `--mat-sys-*` system token from the ThemeGraft `--tg-*` tokens, so stock Material components follow the active theme and mode live. Pre-alpha.

```sh
npm install @themegraft/core @themegraft/angular @themegraft/material
```

```css
/* src/styles.css, instead of @include mat.theme(...) */
@import '@themegraft/material';
```

- Colors, surfaces, outlines, elevation, shape and the type scale come from the theme; container colors are tints made with `color-mix()`.
- Declared on `:root` and `[data-tg-theme]`: works with `tgScope` scopes.
- Buttons use the theme's control radius instead of M3 pills.
- Guide: [Angular Material](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/angular-material.md).

## License

MIT
