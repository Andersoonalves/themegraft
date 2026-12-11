# ADR 0024 — Colour: generator options, chart colours, colour-vision variants, custom sidebar colour

Status: Accepted (2026-12-11). Part of the unpublished 0.2.0. Builds on ADR 0018 and ADR 0021.

## Context

The owner wants the most complete theme personalization possible. A market review (GitHub, Material 3 dynamic colour, Radix, Atlassian, Tailwind/shadcn charts) left four colour gaps after ADR 0021:

1. **Colour-vision deficiency (CVD).** About 1 in 12 men cannot tell the default red/green status colours apart. GitHub ships "protanopia & deuteranopia" and "tritanopia" themes where success turns blue and danger orange; ThemeGraft had nothing.
2. **Chart colours.** Dashboards need a categorical palette that reads on the surface and keeps neighbouring series apart; every app was inventing one.
3. **Generator control.** `themeFromColor` took one colour and nothing else: no own grey, no higher contrast, no scheme style.
4. **Sidebar colour.** The `nav` axis offered four presets, but not "this exact colour", which admin panels ask for first.

0.1.0 themes, AI-made themes and `themeFromColor` output stay valid unchanged: everything is optional, and the default generator output is identical for every existing token (checked against the previous build on 300 colours).

## Decision

### Colour-vision deficiency, GitHub model

- `simulateCvd(rgb, 'protan' | 'deutan' | 'tritan')` in `@themegraft/core/color`: Machado, Oliveira & Fernandes (2009) matrices at severity 1.0 (full dichromacy), applied in linear sRGB. Used by the tests and by the computation below; it never changes what a user without CVD sees.
- New computed colours (`DERIVED_COLORS`) for two variants, `color.protanDeutan.*` and `color.tritan.*`: `success`, `danger`, `warning`, each with `Foreground`, `Subtle` and `SubtleForeground`, plus `chart.1…8`. Status fills keep the lightness and at least the chroma of the theme's own status colour and take a CVD-safe hue (protan/deutan: success 250° blue, danger 50° orange, warning 90° yellow; tritan: success 200° cyan, danger 20° red, warning 70° amber). When hue alone does not separate two statuses for that vision (orange and yellow both read as yellow to a protan), lightness steps up and down until the simulated OKLab distance reaches `VISION_MIN_DISTANCE` (15). Fill and text come from `solidPair` (AA), subtle fills are mixed like ADR 0021's.
- A new axis `vision` (`default`, `protan-deutan`, `tritan`) swaps them in: its presets set `color.success…` and `color.chart.N` to the variant's variables, so every component, Tailwind utility and library integration follows with no change. `default` is an empty preset (no CSS rule). Protan and deutan share one variant, as GitHub does: the confusion lines are close and two settings would only confuse users.
- `info` is not re-hued: it follows `primary`, which the brand owns. In the protan/deutan variant success is blue, so it can sit close to a blue primary; GitHub accepts the same trade-off.

### Chart colours

- `color.chart.1…8`, computed from `color.primary` when the theme does not set them: hue steps of 137.5° (golden angle) from the brand hue, so neighbours land far apart on the wheel; lightness alternates between two levels per mode; chroma 0.15 (gamut-clamped); each colour then pushed to at least 3:1 on `color.surface` (WCAG non-text contrast). Chroma does not depend on the brand, so a grey brand still gets a colourful palette.
- The vision variants reorder the same eight colours (`color.protanDeutan.chart.N`, `color.tritan.chart.N`) to maximize the smallest neighbour distance as that vision sees it: exhaustive search with pruning over the 7! orders that keep `chart.1` first (about 0.1 ms). Reordering, not new colours, keeps a series' colour recognisable when a user toggles the setting.
- A theme may set any `color.chart.N`; the reordered variants then use its colours.
- Tailwind: `--color-chart-1…8`, so `bg-`, `text-`, `fill-`, `stroke-`, `border-chart-N` work; each falls back to an existing role for older theme CSS.

### Generator options

`themeFromColor(color, { neutral, contrast, variant, saturation })` (and `themeCssFromColor`):

- `neutral`: a colour whose hue and tint the neutrals take (warm grey, slate…). Its chroma is capped at 0.04, so backgrounds stay neutral and text contrast is unaffected; the light surface then gets a faint tint instead of pure white.
- `contrast`: `standard` (WCAG 2.2 AA, 4.5:1 text, 3:1 focus), `medium` (6:1 text), `high` (7:1 text, i.e. AAA; 4.5:1 focus ring; borders at 3:1 on surface and background). Applies to every contract pair, to the status fills and to every computed text colour (`deriveColors` takes the target).
- `variant`: `tonal` (default, today's output), `vibrant` (brand chroma ×1.3, accent 60° away, neutrals more tinted), `neutral` (brand chroma capped at 0.06 on pure greys), `mono` (near-black / near-white primary on pure greys; status colours keep their hues because they carry meaning).
- `saturation`: multiplies the brand chroma, 0 to 2. Unknown values throw a `TypeError` (the function is reached from JS, the playground and tools).
- `THEME_CONTRAST_LEVELS` and `THEME_VARIANTS` are exported for UIs. The picker controls for these options belong to the next batch (Lote D); this ADR only ships the API.

### Custom sidebar colour

- `navColorTokens(hex)` returns the eight sidebar colour tokens (`nav.background`, `foreground`, `mutedForeground`, `border`, `hoverBackground`, `activeBackground`, `activeForeground`, `activeIndicator`) for any colour: text is white or a deep ink of the same hue, else pure black or white; hover and active items shade toward the text, or away from it on mid-tone colours where that would cost contrast; muted text equals the text when nothing softer reads. Text and muted text read at AA on the background and the hover, active text on the active item, the indicator at 3:1. One colour serves both modes: it is the user's choice.
- The `nav` axis gains a `custom` preset that reads `--tg-nav-custom-*` variables with the `surface` look as fallback; `navCustomVar(path)` names them.
- `personalizer.setNavColor(hex | null)` / `getNavColor()` (`@themegraft/core/personalize`): sets the variables on `<html>` with `style.setProperty` (allowed under a strict CSP, no `<style>` needed), stores `{ color }` under `tg:nav` (`STORAGE_KEYS.nav`), selects `nav: custom` through the runtime and restores the colour on start. `null` clears it and puts the axis back to the theme. It lives in the personalizer, next to the brand colour, because both are colours the user picks.

### Tools

- MCP `create_theme` and `compose_theme` descriptions, and the authoring guide, list the chart tokens and the vision variants (generated from `DERIVED_COLORS`, `CHART_SIZE`, `VISION_ROLES`, so they cannot drift).

## Measured guarantees

Unit tests, on the six official themes, a 0.1.0 theme and 500 generated themes (seeded, the four variants in turn), in light and dark:

| Check                                                                   | Required | Lowest seen |
| ----------------------------------------------------------------------- | -------- | ----------- |
| Chart colour on `color.surface` (WCAG)                                  | 3:1      | 3.02:1      |
| Chart neighbours, normal vision (OKLab ΔE × 100)                        | 20       | 23.8        |
| Chart neighbours, protan/deutan order, simulated (worst of the two)     | 12       | 14.6        |
| Chart neighbours, tritan order, simulated                               | 12       | 15.5        |
| Status pairs (success/danger/warning), protan/deutan variant, simulated | 15       | 15.6        |
| Status pairs, tritan variant, simulated                                 | 15       | 15.1        |
| CVD status text on fill, and on subtle fill                             | 4.5:1    | 4.52:1      |

For comparison, the default chart order seen by a protan/deutan has neighbours as close as 5.5, and the default success/danger of the official themes are 3 to 9 apart for them (Ember: under 10, over twice that after the switch).

Generator: 500 seeded brand colours in each of the 12 `variant` × `contrast` combinations (every third with its own `neutral`, saturation sweeping 0 to 2), both modes: every contract text pair, success/warning, the ADR 0021 computed text colours and the CVD fills reach the level's text target (4.5, 6 or 7:1), the focus ring its UI target, and with `high` the borders 3:1. `navColorTokens`: 500 seeded colours, every pair above.

## Alternatives

- Separate `protan` and `deutan` variants: more exact, double the tokens, and users rarely know which they have.
- Simulation-driven palettes (optimize hues per theme for each CVD): better numbers, non-deterministic-looking results and much more code; fixed hues plus a lightness guard reach the targets.
- Chart palettes as fixed hex lists (Okabe-Ito, Tableau 10): proven, but ignore the brand and fail 3:1 on dark surfaces without per-mode lists.
- New colours instead of a reorder for CVD charts: higher distances, but series change colour when the setting toggles.
- Sidebar colour as a generated theme override: exact, but needs the resolver in the page and a theme per colour.

## Consequences

- A complete theme's CSS grows by 48 colour variables per mode (8 chart, 40 vision).
- The `vision` axis needs theme CSS compiled by this core or later; with older CSS its variables are undefined and status colours fall back to whatever `var()` fallback the app uses.
- `nav: custom` is restored by the personalizer, not by the anti-flash snippet: a returning user sees the theme's sidebar for the first frame until the personalizer runs. Adding it to the snippet would need `navColorTokens` (or the stored tokens) in the inline script.
- Not done: info re-hued for CVD; a per-CVD palette for illustrations; picker and Angular controls for the generator options and the sidebar colour (Lote D).
