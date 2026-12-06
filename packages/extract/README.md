# @themegraft/extract

Generate a [ThemeGraft](https://github.com/Andersoonalves/themegraft) theme from a web page or an image. Deterministic heuristics by default; optional AI vision refinement when a key is configured. Pre-alpha.

> Copying another organisation's visual identity can infringe its trademarks or design rights. Using the result is your responsibility.

```ts
import { extractFromImage, extractFromUrl } from '@themegraft/extract';

const { theme, report, screenshot } = await extractFromUrl('https://example.com', { dark: true });
const fromImage = await extractFromImage('mockup.png', { name: 'Mock-up' });
```

Reading URLs needs Chromium for Playwright: `npx playwright install chromium`.

## API

| Export                                                   | What it does                                                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `extractFromUrl(url, options?)`                          | Renders the page, samples computed styles, returns `{ theme, report, screenshot }`                 |
| `extractFromImage(pathOrBytes, options?)`                | PNG/JPEG palette by median cut + k-means, returns `{ theme, report }`                              |
| `decodeImage(bytes)`                                     | PNG/JPEG to RGBA, with size limits                                                                 |
| `ExtractError`                                           | Expected failures (bad URL, HTTP error, unsupported image, missing browser)                        |
| `anthropicVisionProvider(options?)`                      | AI vision provider on `@anthropic-ai/sdk` (optional peer); `undefined` without `ANTHROPIC_API_KEY` |
| `VisionProvider`, `parseVisionHints`, `applyVisionHints` | Plug another vision model; its answer is schema-checked and fills only weak values                 |

Options shared by both extractors: `name`, `id`, `base` (theme supplying what the source does not show; default the official `minimal`), `ai` (`true` for the Anthropic provider, or a `VisionProvider`). URL only: `dark`, `timeoutMs` (30 000), `viewport` (1440 × 900), `maxElementsPerRole` (40), `maxDocumentBytes` (5 MB). Image only: `maxBytes` (20 MB), `maxMegapixels` (40), `colors` (12).

`@themegraft/extract/palette` is browser-safe (no Node, Playwright or decoders): `quantize`, `observationsFromPalette`, `observationsFromPage`, `collectPageSample`, `buildTheme`, `fixContrast` and the colour toolkit (`parseColor`, `contrastRatio`, `deltaE`, …).

## Output

- `theme`: DTCG theme, contract complete, light and dark, validated with `validateTheme(theme, { strict: true })`. Contract contrast pairs meet WCAG 2.2 AA in both modes.
- `report`: `tokens` (path, mode, value, source, confidence 0–1), `contrastAdjustments`, `measuredModes`, `ai`, `warnings`, `notes`.
- `screenshot`: PNG of the rendered viewport (URL only).

Limits, safety rules and the full heuristics: [docs guide](https://github.com/Andersoonalves/themegraft/blob/main/apps/docs/guide/extract.md) and [ADR 0015](https://github.com/Andersoonalves/themegraft/blob/main/docs/adr/0015-theme-extraction.md).

## License

MIT
