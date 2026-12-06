# Generate a theme from a website or image

Give ThemeGraft a web page or a picture of an interface and it builds a theme that follows the contract: every required token, light and dark modes, contrast checked. It is a starting point to review, not a pixel copy.

::: warning Your responsibility
Copying another organisation's visual identity can infringe its trademarks or design rights. The tool reproduces what a page shows; whether you may use the result is your decision. Generated themes carry no licence and are tagged `extracted`.
:::

## From the command line

```sh
pnpm add -D @themegraft/cli
npx playwright install chromium        # once, to read web pages

npx themegraft extract https://example.com -o brand.json
npx themegraft extract https://example.com -o brand.json --dark --name "Brand"
npx themegraft extract screenshot.png -o brand.json
npx themegraft validate brand.json
npx themegraft build brand.json -o brand.css
```

`extract` writes three files when given `-o brand.json`:

| File                | Contents                                                          |
| ------------------- | ----------------------------------------------------------------- |
| `brand.json`        | the theme (DTCG, validated, contract complete)                    |
| `brand.report.json` | where every value came from, how sure it is, contrast adjustments |
| `brand.png`         | the page as it was rendered (URLs only)                           |

Without `-o`, the theme is printed to standard output and the summary to standard error.

| Option           | Meaning                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `--name <name>`  | theme name; the id is its slug. Default: the page title, or `Extracted` for images                         |
| `--dark`         | render the page a second time with `prefers-color-scheme: dark` and use its colours if the page changes    |
| `--ai`           | refine with AI vision when `ANTHROPIC_API_KEY` is set; without a key it is skipped and the summary says so |
| `--timeout <ms>` | page load timeout (default 30000)                                                                          |

Exit codes: `0` success, `1` the work failed (invalid theme, page unreachable, unsupported image), `2` wrong usage.

## From code

```ts
import { extractFromImage, extractFromUrl } from '@themegraft/extract';
import { compileCss, resolveTheme } from '@themegraft/core';

const { theme, report, screenshot } = await extractFromUrl('https://example.com', { dark: true });
const css = compileCss(resolveTheme(theme));

const fromImage = await extractFromImage('mockup.png', { name: 'Mock-up' });
```

`@themegraft/extract/palette` holds the same heuristics without Node APIs. In a browser, pass canvas pixels to `themeFromPixels(rgba, width, height, { name })`; it gives the same theme as `extractFromImage` for the same pixels.

## In the playground and from an AI assistant

- The [playground](./playground) has a "Generate from image or website" panel: images are read in the browser; websites are read by the local dev or preview server.
- The [MCP server](./mcp) exposes `extract_theme_from_url` (with `--allow-network`; private addresses refused) and `extract_theme_from_image`.

## What it reads

**A web page** is opened in headless Chromium at 1440 × 900. ThemeGraft reads the computed styles of the body, large blocks, headings, text, links, buttons, inputs, cards, navigation, badges, error elements and code, plus the CSS custom properties on `:root`. Then it assigns roles:

| Token                           | Taken from                                                                  |
| ------------------------------- | --------------------------------------------------------------------------- |
| `color.background`              | a block covering most of the page, else `<body>`                            |
| `color.foreground`              | the most used text colour                                                   |
| `color.primary`                 | the dominant button fill, else a `--primary`/`--brand` variable, else links |
| `color.surface`, `color.border` | card fills and the most common visible border                               |
| `color.danger`                  | error/danger elements, else a `--danger`/`--error` variable                 |
| fonts, sizes, line height       | `<body>`, headings, `<code>`; the most used text sizes                      |
| radii, shadows, spacing         | buttons, inputs and cards; spacing unit from paddings and gaps              |

**An image** (PNG or JPEG) gives a palette: the colour covering the border is the background, the highest-contrast colour is the text, neutrals near the background become surfaces, the most colourful colour with real area becomes primary, a clear red becomes danger.

Anything not found comes from the official **Minimal** theme or is derived from the colours found. If the source shows one mode, the other is derived (same hues, lightness moved). Every contract contrast pair is then checked against WCAG 2.2 AA in both modes; when one fails, the text side is moved until it passes, and the report lists the change.

## The report

```js
{
  source: { kind: 'url', ref: 'https://example.com/' },
  measuredModes: ['light'],
  tokens: [
    { path: 'color.primary', mode: 'light', value: '#0f766e', source: 'background of 2 button(s)', confidence: 0.85 },
    { path: 'radius.lg', value: '18px', source: '1.5 × the card radius', confidence: 0.3 },
    { path: 'motion.duration.fast', value: '120ms', source: 'base theme "minimal"', confidence: 0 },
  ],
  contrastAdjustments: [
    { mode: 'light', token: 'color.mutedForeground', against: 'color.muted', from: '#64748b', to: '#59687f', ratioBefore: 4.21, ratioAfter: 4.6, min: 4.5 },
  ],
  ai: { used: false, note: 'AI refinement not requested.' },
  warnings: [],
  notes: ['Sampled 21 elements and 7 CSS custom properties at 1440×900.'],
}
```

A confidence of `0` means the value is the base theme's; below `0.5`, it was derived. Review those first.

## AI refinement (optional)

With `--ai` (or `ai: true`) and `ANTHROPIC_API_KEY` set, the screenshot or image is sent to Claude (`claude-sonnet-5-5`; set `THEMEGRAFT_AI_MODEL` to change it), which answers with fonts, radii, shadow style and main colours as JSON. Install the optional `@anthropic-ai/sdk` package to use it. The answer is checked against a strict schema and only fills values the heuristics found with low confidence, so it matters most for images. The key is never printed or stored. Without a key, extraction runs as usual and says it skipped AI. You can plug another model with the `VisionProvider` interface.

## Limits

- Colours of the main roles are usually close on conventional pages; roles a page does not show are derived or come from the base theme.
- Fonts are the declared `font-family` names; web font files are not downloaded.
- Hover and focus states, gradients, images and layout are not extracted.
- Pages behind a login, a consent wall or bot protection give whatever the browser was shown.
- From an image only colours can be read: typography, radii, spacing and shadows come from the base theme unless AI refinement supplies them. WebP and AVIF are not supported yet.

## Safety

Only `http` and `https` URLs are accepted. Downloads, audio and video are blocked, navigation times out after 30 s and the whole run after 90 s, HTML larger than 5 MB is refused. Images are limited to 20 MB and 40 megapixels. Nothing from the page runs in Node. The CLI reaches any host you give it, including `localhost`; the MCP tool planned for a later release will refuse private addresses by default.
