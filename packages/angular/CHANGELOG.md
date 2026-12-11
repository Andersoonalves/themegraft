# @themegraft/angular

## 0.2.0

### Minor Changes

- `<themegraft-theme-picker>` gets the redesigned picker of ADR 0026 (Style looks, Reading and accessibility switches, text size slider, Fine-tune with mini previews); a look applies in one undo step.
- The complete picker (ADR 0025): `<themegraft-theme-picker>` gains `locale` and `labels` inputs and the full picker (grouped Customize, sidebar colour, brand options, undo/redo, reset all, preview bar, share, saved looks); "Copy link" uses the configured `urlParam`. `ThemeGraftService` gains `brandOptions` (signal), `setBrandOptions`, `discard` and `reset`, and its `pickerController()` now includes the settings controller. Re-exports `BrandOptions`, `PickerLabels`, `PickerLabelsInput`, `PickerLocale`.
- Settings (ADR 0023): `ThemeGraftService` gains `snapshot`, `restore`, `apply`, `commit`, `undo`, `redo`, `exportSettings`, `importSettings`, `savePreset`, `applyPreset`, `deletePreset`, `setNavColor`, `registerTheme`, `loadThemeCss`, `settingsController()` and the signals `canUndo`, `canRedo`, `previewing`, `presets`, `navColor`. `provideThemeGraft` takes `initialState` (applied during SSR too), `urlParam`, `historyLimit`, `storageKeys.presets` and `storageKeys.nav`. Other tabs are followed automatically.
- Customization axes (ADR 0021): `ThemeGraftService.axes` signal, `setAxis`, `setAxes`, `resetAxes`; `defaultAxes`, `injectAxesCss` and `storageKeys.axes` in `provideThemeGraft`; `[tgScopeAxes]` on `tgScope`; `<themegraft-theme-picker axes="…">` with the picker's "Customize" section.
- df44730: Let end users personalize the theme (ADR 0018). `themeFromColor` builds a contract-complete, WCAG AA theme (light and dark) from one brand colour; `@themegraft/core/personalize` applies and remembers it at runtime; `<tg-theme-picker>` (`@themegraft/core/picker`) lets users pick the theme, light/dark/system and a brand colour; `antiFlashSnippet({ customTheme: true })` paints it before first load. Angular gains `ThemeGraftPickerComponent` and `ThemeGraftService.setBrandColor()`/`brandColor`. The colour toolkit moved from `@themegraft/extract` to `@themegraft/core/color` (still re-exported by extract).

### Patch Changes

- Updated dependencies [bc3425b]
- Updated dependencies [df44730]
  - @themegraft/core@0.2.0

## 0.1.0

### Minor Changes

- 17f1a2a: First release (v0.1.0). `@themegraft/core`: DTCG theme format with the `dev.themegraft` extension, validation with coded errors, composition (`extends`, overrides) and alias resolution, CSS custom property compiler (`--tg-*`, light/dark), runtime (theme/mode switching without reload, scopes, system preference, persistence) and the anti-flash snippet. `@themegraft/angular`: `provideThemeGraft`, `ThemeGraftService` (signals) and the `tgScope` directive for Angular 20+.

### Patch Changes

- Updated dependencies [17f1a2a]
  - @themegraft/core@0.1.0
