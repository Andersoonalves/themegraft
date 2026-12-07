# ADR 0017 — ThemeGraft as the rail for AI-authored themes

Status: Accepted (2026-12-07). Amends ADR 0016 (MCP tool set) and ADR 0004 (core entry points).

## Context

Any assistant can produce a colour palette or a JSON file in seconds. What it cannot promise is that the file has every token an app reads, that each value has the right type, and that text stays readable in light and dark. That promise is ThemeGraft's contract (required tokens, value types, WCAG 2.2 AA pairs). ADR 0016 shipped the read side of the MCP server and left the authoring tools (`create_theme`, `update_tokens`, `get_tokens`, `compare_themes`, `compose_theme`, `check_contrast`) for later. The owner asked to make ThemeGraft the path an assistant takes to create and edit themes, with no model call inside the tools.

## Decision

### Authoring lives in `@themegraft/core`

- New functions in the main entry: `createTheme`, `patchTheme`, `authorTheme`, `checkContrast`, `standaloneTheme`, `diffThemes`. The MCP server and the CLI only parse input and format output.
- **Token maps** are flat and keyed by dot path. A value is a literal or alias (every mode), `{ light?, dark? }` (those modes; on a new token the other modes keep the base theme's value), a DTCG token with `$value` (replaces it) or `null` (removes a token the theme defines). A new token that no base types gets a `$type` inferred from its value (`#…` colour, `px`/`rem` dimension, `ms`/`s` duration, four numbers a cubic Bézier, a path under `font.family`/`font.weight`). Paths must be dot-separated token names; `__proto__` and `$`-names are refused, and a path cannot cross a token.
- **Contrast repair**: `authorTheme` measures every `CONTRAST_PAIRS` entry in every mode and moves the **foreground** in OKLCH lightness until the pair reaches its minimum, the same algorithm extraction already used. Backgrounds (usually brand colours) are never changed. Each change is reported (`fixes`: mode, token, from, to, ratios) and written into the theme as a per-mode value. `fixContrast: false` reports only. A translucent colour is measured over `color.background`.
- The result says `ok` (no error: it compiles), `complete` (level 1) and `accessible` (level 2).
- The colour toolkit (`parseColor`, `contrastRatio`, OKLCH helpers…) moved from `@themegraft/extract` into core, with `pushContrast` and `fixContrastPairs`. Extract re-exports them and its `fixContrast` is now a thin wrapper, so there is one contrast implementation.
- New entry `@themegraft/core/themes` exports `OFFICIAL_THEMES`. A separate entry keeps the six theme files out of app bundles that do not need them. The MCP server re-exports it under its old name.

### MCP tools, resources and prompt

- `create_theme`, `update_tokens`, `compose_theme` return `summary`, `ok`, `complete`, `accessible`, `errors`, `warnings`, `fixes`, `contrastFailures`, the theme and its CSS. A theme with errors is a tool error and is never written. `standalone: true` (always on for `compose_theme`) returns a file without `extends` or aliases.
- `get_tokens`, `compare_themes`, `check_contrast` are read-only.
- Themes come from exactly one of `theme` (object or JSON string), `id` (official) or `path` (a file under `--root`, same realpath check as images). Writing still needs `--allow-write` and stays under `--root` (ADR 0016).
- Tool descriptions list the required tokens grouped by `$type` with an example value, and the contrast pairs, generated from the constants and the Minimal theme so they cannot drift.
- Resource `themegraft://authoring-guide` (Markdown: contract plus workflow) and prompt `author_theme` (brief, optional base). `themegraft://contract` gains `requiredTokenTypes`.

### CLI and docs

- `themegraft themes` lists the official themes; `themegraft contrast <file|id>` prints every pair and exits 1 if one fails. `validate`, `build` and `contrast` resolve `extends` against the official themes, so a theme from `create_theme` builds as it is.
- The docs build writes `llms.txt` (index of the sidebar pages) and `llms-full.txt` (every page as Markdown, includes inlined) into the site root. They are generated, not committed.
- Guide page "Create themes with AI".

## Alternatives

- **Authoring logic inside the MCP package**: faster to write, but the CLI, the playground and apps could not reuse it, and ADR 0016 keeps the server a thin wrapper.
- **Repairing backgrounds too**: would change brand colours the assistant chose on purpose. Moving the foreground keeps intent and is what extraction already did.
- **Returning failures without repairs by default**: the assistant would loop on contrast by trial and error; a deterministic repair with a report is faster and still visible.
- **A model call to pick "nicer" fixes**: rejected by ADR 0010 (deterministic tools).

## Consequences

- Core grows by the colour toolkit and the authoring functions (pure, browser-safe). `@themegraft/core/themes` is a new public entry.
- A repaired foreground becomes a literal per-mode value, replacing an alias in that mode.
- Minor version for `core`, `mcp`, `cli`; `extract` gets a patch (internal move, same API).
