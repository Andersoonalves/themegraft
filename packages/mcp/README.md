# @themegraft/mcp

[ThemeGraft](https://github.com/Andersoonalves/themegraft) as an MCP server (stdio) for AI assistants. Pre-alpha.

```sh
claude mcp add themegraft -- npx -y @themegraft/mcp            # read-only, offline
claude mcp add themegraft -- npx -y @themegraft/mcp --allow-network --allow-write
```

Tools: `list_themes`, `get_theme`, `validate_theme`, `build_css`, `extract_theme_from_url`, `extract_theme_from_image`. Resources: `themegraft://themes/{id}`, `themegraft://contract`, `themegraft://schema`.

Options: `--root <dir>` (folder for image paths and written files, default the current folder), `--allow-write` (write only inside the root), `--allow-network` (let `extract_theme_from_url` open pages), `--allow-private-network` (also localhost and private addresses), `--timeout <ms>`. Exit codes of the binary: `0` normal end (or `--help`/`--version`), `2` bad option.

Every tool wraps `@themegraft/core` or `@themegraft/extract`; no AI call unless a call asks for `ai` and `ANTHROPIC_API_KEY` is set. Setup for other clients, safety and limits: [Use ThemeGraft from an AI assistant](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/mcp.md).

Copying another organisation's visual identity can infringe its rights; using the result is your responsibility.

## License

MIT
