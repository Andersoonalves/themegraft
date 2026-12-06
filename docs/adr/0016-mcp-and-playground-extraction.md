# ADR 0016 — MCP server and playground panel for theme extraction

Status: Accepted (2026-12-05). Amends ADR 0010 (tool set, flags, timing) and completes phase B of ADR 0015.

## Context

ADR 0015 made extraction available from the command line and set the rules an MCP tool must follow. The owner wants the same feature in the MCP server and in the playground. ADR 0010 planned `@themegraft/mcp` for v0.2 with a larger tool set and a `--themes-dir` write root, and allowed no network access at all.

## Decision

### `@themegraft/mcp` now, with a smaller first tool set

- New package `@themegraft/mcp`, binary `themegraft-mcp` (`npx @themegraft/mcp`), official TypeScript SDK (`@modelcontextprotocol/sdk`), **stdio** transport only (ADR 0010 unchanged on this). A separate binary instead of a `themegraft mcp` subcommand: the MCP server and the CLI have different audiences and dependencies, and ADR 0010 already named the package.
- Tools: `list_themes`, `get_theme`, `validate_theme`, `build_css` (named for what it returns; ADR 0010 called it `generate_theme_css`), `extract_theme_from_url`, `extract_theme_from_image`. Resources: `themegraft://themes/{id}` per official theme, `themegraft://contract` (required tokens, contrast pairs, supported contracts, as JSON) and `themegraft://schema` (the theme JSON Schema).
- `compare_themes`, `compose_theme`, `get_tokens`, `create_theme`, `update_tokens` and `check_contrast` stay on the v0.2 list. They are not needed to use extraction and each needs its own design (composition inputs, diff format).
- Every tool is a thin wrapper over `@themegraft/core` and `@themegraft/extract`. The text summary of an extraction is the shared `summarizeExtraction` from `@themegraft/extract`, the same lines the CLI prints.

### Flags and safety (amends ADR 0010)

- **Read-only by default.** `--allow-write` lets `build_css` and the extraction tools write their result to `outputPath`. `--root <dir>` (default: the current folder) replaces `--themes-dir`: image paths are read and files written only under it. Both reads and writes resolve symlinks (`realpath`) and refuse anything outside the root; a new file must be in an existing folder under it.
- **No network by default.** `--allow-network` enables `extract_theme_from_url`; this is the one exception to ADR 0010's "no network" rule, as ADR 0015 set it. With it, private, loopback, link-local, CGNAT, multicast and reserved IPv4/IPv6 addresses are refused (`blockPrivateNetwork` in `extractFromUrl`): the host name is resolved and checked before the browser starts, every request the page makes is checked, and the redirect chain of the main document is checked after loading. `--allow-private-network` lifts this for local development. ADR 0015's limits stay: http(s) only, 30 s navigation timeout (`--timeout`), 5 MB documents, 20 MB images (base64 input is capped before decoding).
- AI vision runs only when the call asks for `ai` and the server process has `ANTHROPIC_API_KEY`. The key is never printed. Logs go to stderr; stdout carries only the protocol.
- Errors are returned as tool errors (`isError: true`) with one readable line; nothing is thrown to the client.

### Playground panel

- "Generate from image or website" sits above the gallery. An image (PNG, JPEG, WebP) is decoded in the browser with `createImageBitmap` and a canvas, then `themeFromPixels` from `@themegraft/extract/palette` (new, browser-safe) builds the theme: the image never leaves the browser. `extractFromImage` uses the same function, so both give the same theme for the same pixels.
- A website is read by a small middleware (`POST ./api/extract`) that the playground's Vite config adds to the **dev and preview servers only**. It calls `extractFromUrl` and returns the theme and report. It accepts same-origin POSTs only (`Sec-Fetch-Site`) and bodies up to 10 kB. Like the CLI, it allows `localhost` pages: it is a local tool run by the person who chooses the address. The static build has no server; the panel then explains this and shows the `npx themegraft extract <url>` command.
- The result opens in the existing editor (same live preview and validation), with the key colours, the contrast fixes, the full report table and Download JSON / Download CSS.

### Extracted themes carry the base theme's optional tokens

Apps read optional tokens too (the playground reads `color.accent`, `color.success`, `color.warning`, `font.size.xl`, `shadow.lg`…). Without them an extracted theme fell back to another theme's values on screen. `buildTheme` now copies these optional tokens from the base theme when it has them; `color.accent` follows the extracted primary. The report lists them with confidence 0 (0.3 for the accent).

## Alternatives

- `themegraft mcp` subcommand: one fewer package, but it would pull the MCP SDK into every CLI install and mix two audiences.
- A hosted extraction API for the static playground: needs hosting, abuse limits and a privacy policy. The CLI covers that case.
- Uploading images to the dev server: no gain, since the palette code already runs in the browser.

## Consequences

- `pnpm test` covers the MCP tools through the SDK's in-memory transport (tool list, each tool, read and write refusals, symlink escape, network and private-address refusals). `pnpm e2e` gains a `playground-server` project (`vite preview` on port 4177) for image and URL extraction, and the static playground checks the CLI hint.
- Known limits of the address guard: Chromium resolves names itself, so a host whose DNS answer changes between our check and Chromium's (DNS rebinding) is not caught; intermediate redirect hops are only seen after loading (a request to a private address that answers with a redirect has already been sent). Run the server with network off, or in a network sandbox, when that matters.
