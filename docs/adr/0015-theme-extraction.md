# ADR 0015 — Theme extraction from a URL or an image

Status: Accepted (2026-12-05). Amends ADR 0004 (adds two packages) and sets the rules the MCP tool must follow when it exposes extraction (ADR 0010).

## Context

The owner asked: given a website, a link or an image, ThemeGraft should generate a theme that is a faithful copy, or the closest it can get. It must be available from the command line, the MCP server and the playground. The engine must work **without AI by default**; AI vision is an optional refinement used only when a key is configured.

A page or a picture does not contain a theme. It contains rendered pixels and computed styles. Any extraction is an interpretation, so the output must say where each value came from and how sure we are.

## Decision

### Packages (amends ADR 0004)

- `@themegraft/extract` — extraction engine. Two entries:
  - `.` (Node): `extractFromUrl`, `extractFromImage`, `decodeImage`, the AI provider interface and an Anthropic provider.
  - `./palette` (browser-safe, no Node API): colour toolkit, `quantize`, the page and image heuristics, `buildTheme`, `fixContrast`. The playground uses this entry with canvas pixels.
- `@themegraft/cli` — the `themegraft` command (Commander): `extract`, `validate`, `build`. It holds no theme logic; it calls core and extract. It arrives earlier than ADR 0004 planned (v0.2) because extraction needs a command line now; `themes` (list) stays for v0.2.
- `@themegraft/core` does not change and gains no dependency. Extraction decides nothing about what a theme means: it produces a theme document that core validates.

### Flow

1. **Observe.** URL: open the page in headless Chromium through Playwright (desktop viewport 1440 × 900, light colour scheme; with `--dark`, a second render with `prefers-color-scheme: dark`). A script in the page reads computed styles of representative elements (body, large blocks, headings, text, links, buttons, inputs, cards and panels, nav, badges, danger/error elements, code, dividers), the custom properties declared on `:root`/`html`/`body`, and normalises every colour to sRGB through a 1 × 1 canvas (so `oklch()`, `color-mix()` and named colours all work). A viewport screenshot is kept as reference. Image: decode PNG or JPEG, build a palette by binned median cut refined with k-means (own code, no dependency), and record each colour's area and how much of the image border it covers.
2. **Assign roles** (the contract's colour tokens) by area, frequency, luminance, chroma and the element they came from:
   - page: background = the colour of a block covering half the viewport, else `<body>`'s (else the browser canvas); foreground = the most used text colour on page-toned backgrounds; primary = the dominant button fill (a coloured one wins unless it is rare), else a `--primary`/`--brand`/`--accent` variable, else the link colour; surface = card fills; border = the most common visible border on inputs/cards/dividers; danger = danger/error elements, else a variable; fonts, sizes, weights, line height, radii (pill buttons detected), shadows and the spacing unit from the same elements.
   - image: background = the colour covering most of the border; text = the highest-contrast colour; surface/muted = neutrals close to the background; primary = the most colourful swatch with real area; danger = a clearly red swatch.
3. **Fill gaps.** Anything not observed comes from a base theme (default: the official `minimal`, bundled at build time) or is derived from observed colours (for example surface = background moved 3 % toward the text).
4. **Second mode.** If the source shows only one mode, the other is derived: same hues, lightness moved to a dark (or light) ramp, accents lightened (or darkened). A dark-first source gives `defaultMode: "dark"`.
5. **Contrast.** Every pair in `CONTRAST_PAIRS` must meet WCAG 2.2 AA in both modes. When one does not, the foreground side is moved in OKLCH lightness until it passes, so brand fills stay as measured. Each change is reported (token, before, after, ratios).
6. **Validate and report.** The theme is validated with `validateTheme(theme, { strict: true })`; a failure is a bug and throws. The report lists, per token (and per mode for colours), the value, its source and a confidence from 0 to 1, plus contrast adjustments, AI use and notes.

### Optional AI vision

- A small `VisionProvider` interface (`describe(image) → unknown`). The built-in provider uses the official `@anthropic-ai/sdk` (optional peer dependency) with model `claude-sonnet-5-5` (override with `THEMEGRAFT_AI_MODEL`).
- Off by default. With `--ai` and no `ANTHROPIC_API_KEY`, it is skipped and the report says so; the extraction still succeeds. A provider failure is reported and skipped, never fatal.
- The answer is untrusted input: it is parsed with a strict schema (hex colours, bounded radii, font names filtered to safe characters) and may only fill values the heuristics measured with low confidence (fonts, radii and shadows below 0.6; colours below 0.5). It can never override what the page clearly showed.
- The key is read from the environment or an option and never printed, logged or written to the report.

### Safety

- Only absolute `http:` and `https:` URLs; URLs with credentials are refused. In the page, requests other than http(s)/data/blob are aborted, as are audio/video requests; downloads are cancelled (`acceptDownloads: false`); service workers are blocked.
- Timeouts: navigation 30 s by default; the whole extraction is capped at three times that. HTML documents announced larger than 5 MB are refused; HTTP errors (≥ 400) fail the extraction.
- Images: at most 20 MB and 40 megapixels (checked from the PNG header before decoding; enforced by the JPEG decoder). Only PNG and JPEG are decoded; nothing is executed.
- The page's own JavaScript runs inside Chromium's sandbox (single-page apps need it to render). Nothing from the page is executed in Node; the sample is plain data.
- Strings that reach the theme (font names, the theme name) obey core's safe-string rules; the theme is validated before it is returned.
- The CLI reaches whatever host the person gives it, including `localhost`: the person running it chooses the target. **The MCP tool (phase B) must not inherit this**: it must be opt-in (`--allow-network`), refuse private, loopback and link-local addresses by default (checked on every request, including redirects) and keep these limits. That is the one exception to ADR 0010's "no network access" rule, and it stays off unless the server is started with the flag.

### Honest limits

- Colours of the main roles are usually close (within a few ΔE) on conventional pages. Roles a page does not show (a muted fill, a danger colour on a page without errors) are derived or come from the base theme, with low confidence in the report.
- Fonts are the declared `font-family` stacks; web fonts are not downloaded or embedded. Hover/focus states, gradients, images, illustrations and layout are not extracted. Pages behind login, consent walls or bot protection give what the browser was shown.
- From an image, only colours can be read: typography, radii, spacing, shadows and motion come from the base theme unless AI refinement supplies them.
- The theme is a starting point to review, not a pixel copy.

### Responsibility

Copying another organisation's visual identity can infringe trademarks or design rights. The tool reproduces what a page shows; deciding whether that use is allowed is the responsibility of the person who runs it. The docs, the package README and the CLI help say so. Generated themes carry no licence claim and are tagged `extracted`.

## Alternatives

- **AI-first extraction** (send a screenshot, ask for a theme): non-deterministic, needs a key and network, hard to test, can invent values. Rejected as the default; kept as an optional, bounded refinement.
- **Parse CSS files instead of rendering**: misses runtime styles, CSS-in-JS and cascade results. Computed styles are what users see.
- **`sharp` or `node-canvas` for images**: native binaries, large installs. `pngjs` (MIT) and `jpeg-js` (BSD-3-Clause) are pure JavaScript and small; WebP/AVIF are not supported yet.
- **Palette libraries** (node-vibrant, quantize): extra dependency for ~150 lines of code we can test directly.
- **Putting extraction in core**: would add Playwright and image decoders to every consumer of core.

## Consequences

- Playwright becomes a runtime dependency of `@themegraft/extract` (browsers installed separately with `npx playwright install chromium`). Image-only users still install the package but never launch a browser.
- `pnpm test` covers the heuristics, images and the CLI without a browser; the URL path and the visual palette comparison run in `pnpm e2e` against local fixture pages, never the internet.
- Phase B adds the MCP tool (rules above) and a playground panel using `@themegraft/extract/palette`.
