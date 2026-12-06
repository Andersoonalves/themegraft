# @themegraft/cli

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
