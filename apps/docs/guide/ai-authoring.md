# Create themes with AI

An assistant can write a theme in seconds. What it cannot promise on its own is that the theme has every token your app reads, that its values have the right types, and that text stays readable in light and dark. ThemeGraft is the rail for that: the assistant asks for the colours and sizes it wants, and ThemeGraft returns a theme that validates against the [contract](./contract), passes WCAG 2.2 AA on every contract pair, and compiles to the same `--tg-*` variables every other theme uses. Nothing in this path calls an AI model: the checks and the repairs are plain, repeatable code.

## With the MCP server

Set up `@themegraft/mcp` as described in [Use from an AI assistant](./mcp), then ask in plain words:

- _"Create a ThemeGraft theme for a calm reading app, based on grove, with a teal primary. Save it to themes/reader.json."_
- _"In themes/reader.json make the dark background warmer and check contrast."_
- _"Compare themes/reader.json with grove and tell me what changed."_

The assistant calls these tools:

| Tool             | What it does                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_theme`   | A new theme from a partial token map, usually on an official theme (`extends`). Validates, repairs contrast, returns the theme, its CSS and a report. |
| `update_tokens`  | Changes tokens of a theme (JSON, an official `id` or a file under `--root`). Same guarantees. `null` removes a token the theme defines.               |
| `compose_theme`  | Layers several themes (official ids or theme JSON) plus a token map into one standalone theme.                                                        |
| `get_tokens`     | Every token after `extends` and aliases: path, `$type`, CSS variable, value per mode. Optional `prefix`.                                              |
| `compare_themes` | Token-by-token difference between two themes, per mode, plus the contrast failures of each.                                                           |
| `check_contrast` | The contrast ratio of every contract pair in every mode, and whether it passes. Changes nothing.                                                      |

It can also read `themegraft://authoring-guide` (the contract and this workflow, written for an assistant), `themegraft://contract` (required tokens with their `$type`, contrast pairs) and use the `author_theme` prompt, which starts a theme from a short brief.

### Token maps

`create_theme`, `update_tokens` and `compose_theme` take tokens as a flat map keyed by dot path. Only the tokens that differ from the base are needed:

```json
{
  "id": "reader",
  "name": "Reader",
  "extends": ["grove"],
  "tokens": {
    "color.primary": { "light": "#2a9d8f", "dark": "#7dd3c8" },
    "color.background": { "dark": "#14171a" },
    "radius.md": "10px",
    "font.family.body": ["Literata", "Georgia", "serif"]
  }
}
```

A value is a literal (`"#2a9d8f"`, `"10px"`, `600`), an alias (`"{color.brand.600}"`), values per mode (`{ "light": …, "dark": … }`, other modes keep theirs) or a full DTCG token (`{ "$type": "color", "$value": "#2a9d8f" }`). A new token gets its `$type` from its value (`#…` is a colour, `10px` a dimension, `150ms` a duration).

### What comes back

```json
{
  "summary": "Theme \"Reader\" (reader): valid; contract complete; every contrast pair passes WCAG AA.\nFixed color.primaryForeground (light) on color.primary: #ffffff -> #262626, 3.32:1 -> 4.55:1.",
  "ok": true,
  "complete": true,
  "accessible": true,
  "errors": [],
  "warnings": [],
  "fixes": [
    {
      "mode": "light",
      "token": "color.primaryForeground",
      "against": "color.primary",
      "from": "#ffffff",
      "to": "#262626",
      "ratioBefore": 3.32,
      "ratioAfter": 4.55,
      "min": 4.5
    }
  ],
  "contrastFailures": [],
  "theme": { "…": "the theme JSON" },
  "css": "[data-tg-theme=\"reader\"] { … }"
}
```

- `ok`: no validation error, so the theme compiles. With errors the call is a tool error and lists them with a code, a path and a message the assistant can act on.
- `complete`: every [required token](./contract) is present (contract level 1).
- `accessible`: every contrast pair passes WCAG 2.2 AA in every mode (level 2).
- `fixes`: what ThemeGraft changed for contrast. It moves the **foreground** of a failing pair (text, focus ring) in OKLCH lightness until the pair passes; the backgrounds the assistant chose, usually brand colours, stay as given. Pass `fixContrast: false` to get the failures without repairs.

`standalone: true` returns a file with no `extends` and no aliases, every value resolved, for apps that load one file. `outputPath` writes the theme when the server runs with `--allow-write`, only inside `--root`; a theme with errors is never written.

## From the command line

```sh
npx @themegraft/cli themes             # official theme ids, names and modes
npx @themegraft/cli contrast reader.json   # every pair, its ratio and pass/FAIL; exit 1 if one fails
npx @themegraft/cli contrast grove         # an official theme by id
```

`validate`, `build` and `contrast` resolve `extends` against the official themes, so a theme made with `create_theme` builds as it is.

## For any assistant: llms.txt

The documentation site publishes [`/llms.txt`](/llms.txt), an index of these pages, and [`/llms-full.txt`](/llms-full.txt), every page in one Markdown file. Both are generated from the docs at build time. Point an assistant without the MCP server at `llms-full.txt` and ask it to follow the theme contract; then check its result with `themegraft validate` and `themegraft contrast`.

## In code

The same rail is part of `@themegraft/core`: `createTheme`, `patchTheme`, `authorTheme` (validate and repair contrast), `checkContrast`, `standaloneTheme` and `diffThemes`. See the [core reference](/reference/core#authoring).
