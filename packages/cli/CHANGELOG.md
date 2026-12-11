# @themegraft/cli

## 0.2.0

### Minor Changes

- `themegraft axes` lists the customization axes (ADR 0021); `--css [-o file]` writes their stylesheet.
- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks.
- bc3425b: Authoring rail for AI-made themes (ADR 0017). Core: `createTheme`, `patchTheme`, `authorTheme` (validate and repair WCAG AA contrast), `checkContrast`, `standaloneTheme`, `diffThemes`, the colour toolkit, and a new `@themegraft/core/themes` entry with the official themes. MCP: `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt. CLI: `themegraft themes` and `themegraft contrast`; `validate`, `build` and `contrast` resolve `extends` against the official themes. Extract: the colour helpers now come from core (same exports).

### Patch Changes

- Updated dependencies [bc3425b]
- Updated dependencies [df44730]
  - @themegraft/core@0.2.0
  - @themegraft/extract@0.2.0

## 0.1.0

### Minor Changes

- 67cbd1a: New packages. `@themegraft/extract` generates a contract-complete theme (light and dark, WCAG AA contrast) from a web page (`extractFromUrl`, Playwright) or an image (`extractFromImage`, PNG/JPEG), with a report of the source and confidence of every value and optional AI vision refinement. `@themegraft/cli` adds the `themegraft` command: `extract`, `validate` and `build`.

### Patch Changes

- 68b25da: New package `@themegraft/mcp`: an MCP server (stdio, `themegraft-mcp`) with `list_themes`, `get_theme`, `validate_theme`, `build_css`, `extract_theme_from_url` and `extract_theme_from_image`; read-only and offline unless started with `--allow-write` / `--allow-network`, private addresses refused by default. `@themegraft/extract` adds `themeFromPixels` (browser-safe), `summarizeExtraction`, the `blockPrivateNetwork` option, and copies the base theme's optional tokens into extracted themes. The playground gains a "Generate from image or website" panel.
- Updated dependencies [68b25da]
- Updated dependencies [67cbd1a]
- Updated dependencies [17f1a2a]
  - @themegraft/extract@0.1.0
  - @themegraft/core@0.1.0
