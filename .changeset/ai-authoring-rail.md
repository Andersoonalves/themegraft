---
'@themegraft/core': minor
'@themegraft/mcp': minor
'@themegraft/cli': minor
'@themegraft/extract': patch
---

Authoring rail for AI-made themes (ADR 0017). Core: `createTheme`, `patchTheme`, `authorTheme` (validate and repair WCAG AA contrast), `checkContrast`, `standaloneTheme`, `diffThemes`, the colour toolkit, and a new `@themegraft/core/themes` entry with the official themes. MCP: `create_theme`, `update_tokens`, `compose_theme`, `get_tokens`, `compare_themes`, `check_contrast`, the `themegraft://authoring-guide` resource and the `author_theme` prompt. CLI: `themegraft themes` and `themegraft contrast`; `validate`, `build` and `contrast` resolve `extends` against the official themes. Extract: the colour helpers now come from core (same exports).
