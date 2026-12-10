# @themegraft/core

## 0.2.0

### Minor Changes

- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks. Core: `DERIVED_TOKENS`, `TEXT_TRANSFORMS`, type checks for personality tokens (`INVALID_TYPE`, a warning, an error with `strict`); `themeFromColor` carries Minimal's personality.
- bc3425b: Authoring rail for AI-made themes (ADR 0017). Core: `createTheme`, `patchTheme`, `authorTheme` (validate and repair WCAG AA contrast), `checkContrast`, `standaloneTheme`, `diffThemes`, the colour toolkit, and a new `@themegraft/core/themes` entry with the official themes. MCP: `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt. CLI: `themegraft themes` and `themegraft contrast`; `validate`, `build` and `contrast` resolve `extends` against the official themes. Extract: the colour helpers now come from core (same exports).
- df44730: Let end users personalize the theme (ADR 0018). `themeFromColor` builds a contract-complete, WCAG AA theme (light and dark) from one brand colour; `@themegraft/core/personalize` applies and remembers it at runtime; `<tg-theme-picker>` (`@themegraft/core/picker`) lets users pick the theme, light/dark/system and a brand colour; `antiFlashSnippet({ customTheme: true })` paints it before first load. Angular gains `ThemeGraftPickerComponent` and `ThemeGraftService.setBrandColor()`/`brandColor`. The colour toolkit moved from `@themegraft/extract` to `@themegraft/core/color` (still re-exported by extract).

## 0.1.0

### Minor Changes

- 17f1a2a: First release (v0.1.0). `@themegraft/core`: DTCG theme format with the `dev.themegraft` extension, validation with coded errors, composition (`extends`, overrides) and alias resolution, CSS custom property compiler (`--tg-*`, light/dark), runtime (theme/mode switching without reload, scopes, system preference, persistence) and the anti-flash snippet. `@themegraft/angular`: `provideThemeGraft`, `ThemeGraftService` (signals) and the `tgScope` directive for Angular 20+.
