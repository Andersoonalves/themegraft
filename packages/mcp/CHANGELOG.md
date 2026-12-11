# @themegraft/mcp

## 0.2.0

### Minor Changes

- `create_theme`, `compose_theme` and the authoring guide list the chart colours and the colour-vision variants (ADR 0024).
- `list_axes` lists the accessibility and style axes of ADR 0022 and the media query of each `system` value.
- `list_axes`: the customization axes (ADR 0021), their presets and the variables each sets, optionally with the stylesheet; `create_theme` lists the new shell tokens and computed colours.
- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks. MCP: `create_theme` and the authoring guide list the personality tokens with their defaults and recipes (filled, underlined, glass, pill, dense).
- bc3425b: Authoring rail for AI-made themes (ADR 0017). Core: `createTheme`, `patchTheme`, `authorTheme` (validate and repair WCAG AA contrast), `checkContrast`, `standaloneTheme`, `diffThemes`, the colour toolkit, and a new `@themegraft/core/themes` entry with the official themes. MCP: `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt. CLI: `themegraft themes` and `themegraft contrast`; `validate`, `build` and `contrast` resolve `extends` against the official themes. Extract: the colour helpers now come from core (same exports).

### Patch Changes

- Updated dependencies [bc3425b]
- Updated dependencies [df44730]
  - @themegraft/core@0.2.0
  - @themegraft/extract@0.2.0

## 0.1.0

### Minor Changes

- 68b25da: New package `@themegraft/mcp`: an MCP server (stdio, `themegraft-mcp`) with `list_themes`, `get_theme`, `validate_theme`, `build_css`, `extract_theme_from_url` and `extract_theme_from_image`; read-only and offline unless started with `--allow-write` / `--allow-network`, private addresses refused by default. `@themegraft/extract` adds `themeFromPixels` (browser-safe), `summarizeExtraction`, the `blockPrivateNetwork` option, and copies the base theme's optional tokens into extracted themes. The playground gains a "Generate from image or website" panel.

### Patch Changes

- Updated dependencies [68b25da]
- Updated dependencies [67cbd1a]
- Updated dependencies [17f1a2a]
  - @themegraft/extract@0.1.0
  - @themegraft/core@0.1.0
