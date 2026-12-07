# @themegraft/extract

## 0.2.0

### Minor Changes

- bc3425b: Authoring rail for AI-made themes (ADR 0017). Core: `createTheme`, `patchTheme`, `authorTheme` (validate and repair WCAG AA contrast), `checkContrast`, `standaloneTheme`, `diffThemes`, the colour toolkit, and a new `@themegraft/core/themes` entry with the official themes. MCP: `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt. CLI: `themegraft themes` and `themegraft contrast`; `validate`, `build` and `contrast` resolve `extends` against the official themes. Extract: the colour helpers now come from core (same exports).
- df44730: Let end users personalize the theme (ADR 0018). `themeFromColor` builds a contract-complete, WCAG AA theme (light and dark) from one brand colour; `@themegraft/core/personalize` applies and remembers it at runtime; `<tg-theme-picker>` (`@themegraft/core/picker`) lets users pick the theme, light/dark/system and a brand colour; `antiFlashSnippet({ customTheme: true })` paints it before first load. Angular gains `ThemeGraftPickerComponent` and `ThemeGraftService.setBrandColor()`/`brandColor`. The colour toolkit moved from `@themegraft/extract` to `@themegraft/core/color` (still re-exported by extract).

### Patch Changes

- Updated dependencies [bc3425b]
- Updated dependencies [df44730]
  - @themegraft/core@0.2.0

## 0.1.0

### Minor Changes

- 68b25da: New package `@themegraft/mcp`: an MCP server (stdio, `themegraft-mcp`) with `list_themes`, `get_theme`, `validate_theme`, `build_css`, `extract_theme_from_url` and `extract_theme_from_image`; read-only and offline unless started with `--allow-write` / `--allow-network`, private addresses refused by default. `@themegraft/extract` adds `themeFromPixels` (browser-safe), `summarizeExtraction`, the `blockPrivateNetwork` option, and copies the base theme's optional tokens into extracted themes. The playground gains a "Generate from image or website" panel.
- 67cbd1a: New packages. `@themegraft/extract` generates a contract-complete theme (light and dark, WCAG AA contrast) from a web page (`extractFromUrl`, Playwright) or an image (`extractFromImage`, PNG/JPEG), with a report of the source and confidence of every value and optional AI vision refinement. `@themegraft/cli` adds the `themegraft` command: `extract`, `validate` and `build`.

### Patch Changes

- Updated dependencies [17f1a2a]
  - @themegraft/core@0.1.0
