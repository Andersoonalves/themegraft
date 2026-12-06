# Use ThemeGraft from an AI assistant (MCP)

`@themegraft/mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server. It lets an AI assistant (Claude Code, Claude Desktop, Cursor, VS Code and other MCP clients) list, validate and compile themes, and generate a theme from a website or an image. Every tool runs ThemeGraft's own deterministic code; the server calls no AI model unless you ask for AI vision and give it a key.

::: warning Pre-alpha
The packages are not published to npm yet. Until they are, build the repository (`pnpm install && pnpm build`) and replace `npx -y @themegraft/mcp` below with `node /path/to/themegraft/packages/mcp/dist/cli.js`.
:::

## Set it up

The server talks over stdio. Start it from the folder whose files it may read (or pass `--root`).

**Claude Code**

```sh
claude mcp add themegraft -- npx -y @themegraft/mcp
# reading websites and saving files too:
claude mcp add themegraft -- npx -y @themegraft/mcp --allow-network --allow-write
```

**Claude Desktop** (`claude_desktop_config.json`), **Cursor** (`.cursor/mcp.json`) and most other clients:

```json
{
  "mcpServers": {
    "themegraft": {
      "command": "npx",
      "args": ["-y", "@themegraft/mcp", "--root", "/path/to/your/project", "--allow-network"]
    }
  }
}
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "themegraft": { "type": "stdio", "command": "npx", "args": ["-y", "@themegraft/mcp"] }
  }
}
```

Then ask, for example: _"Make a ThemeGraft theme from screenshot.png and save it to themes/brand.json"_, or _"Validate themes/brand.json and fix the errors"_.

## Options

| Flag                      | Effect                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `--root <dir>`            | Folder for image paths and written files. Default: the folder the server starts in.   |
| `--allow-write`           | Let tools write their result (`outputPath`), only inside `--root`. Off: read-only.    |
| `--allow-network`         | Let `extract_theme_from_url` open web pages. Off: no network at all.                  |
| `--allow-private-network` | Also allow `localhost` and private addresses (for local development). Off by default. |
| `--timeout <ms>`          | Page load timeout for URL extraction. Default 30000.                                  |

For AI vision (`ai: true` in an extraction call), set `ANTHROPIC_API_KEY` in the server's environment (the `env` block of the client config) and install `@anthropic-ai/sdk`. Without a key the extraction still works and says it skipped AI.

## Tools

| Tool                       | What it does                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `list_themes`              | Official themes: id, name, description, modes, tags.                                                                   |
| `get_theme`                | Full JSON of an official theme.                                                                                        |
| `validate_theme`           | Checks a theme (object or JSON string; `strict` for required tokens). Returns errors and warnings with codes.          |
| `build_css`                | Compiles a theme, or an official one by `id`, to `--tg-*` CSS. Optional `minify`, `outputPath`.                        |
| `extract_theme_from_url`   | Generates a theme from an http(s) page (`name`, `dark`, `ai`, `outputPath`). Needs `--allow-network`.                  |
| `extract_theme_from_image` | Generates a theme from a PNG/JPEG: `path` under the root, or `data` as base64 / data URL (`name`, `ai`, `outputPath`). |

Extraction answers with a short summary, the theme and the report (source and confidence of every value, contrast fixes). See [Theme from a website or image](./extract) for how it works and its limits.

Resources: `themegraft://themes/{id}` (each official theme), `themegraft://contract` (required tokens, contrast pairs) and `themegraft://schema` (the theme JSON Schema).

## Safety

- Read-only and offline unless you pass the flags above.
- Paths are resolved (symlinks included) and must stay inside `--root`; anything else is refused.
- With `--allow-network`, only `http:` and `https:` addresses are read, and private, loopback and link-local addresses are refused, for the page and every request it makes. Pages load in headless Chromium with a timeout and size limits; images are limited to 20 MB.
- The address check runs before Chromium resolves the name, so a DNS answer that changes in between (DNS rebinding) is not caught. Keep network off, or run the server in a network sandbox, if the assistant may be steered by untrusted content.
- The API key is never printed. Logs go to stderr.

Copying another organisation's visual identity can infringe its rights; using the result is your responsibility.
