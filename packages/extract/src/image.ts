// Image heuristics: which palette colour plays which role. Browser-safe (no decoding here).
import { buildTheme } from './build.js';
import { chroma, contrastRatio, deltaE, isDark, toHex, toOklch } from './color.js';
import { quantize, type Swatch } from './quantize.js';
import type { BuildOptions, ColorRole, ExtractResult, Finding, Observations } from './types.js';
import type { Rgb } from './color.js';

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Assigns roles to a palette by luminance, chroma and area:
 * - background: the colour covering most of the image border (else the largest);
 * - foreground: the strongest-contrast neutral colour (text);
 * - surface / muted: neutral colours a little away from the background;
 * - primary: the most colourful swatch with a real area; danger: a clearly red swatch.
 * Fonts, radii, spacing and shadows cannot be read from pixels and are left to the base theme.
 */
export function observationsFromPalette(swatches: Swatch[]): Observations {
  const usable = swatches.filter((s) => s.share >= 0.002);
  if (usable.length === 0) return { colors: {} };
  const found: Partial<Record<ColorRole, Finding<Rgb>>> = {};
  const set = (role: ColorRole, s: Swatch, why: string, confidence: number) => {
    found[role] = { value: { ...s.color, a: 1 }, source: `image palette: ${why}`, confidence };
  };

  const byEdge = [...usable].sort((a, b) => b.edgeShare - a.edgeShare);
  const bg = byEdge[0]!.edgeShare >= 0.3 ? byEdge[0]! : usable[0]!;
  set(
    'background',
    bg,
    bg.edgeShare >= 0.3
      ? `covers ${pct(bg.edgeShare)} of the image border`
      : `largest area (${pct(bg.share)})`,
    bg.edgeShare >= 0.5 ? 0.8 : 0.6,
  );
  const dark = isDark(bg.color);
  // Text: the highest-contrast colour (dark indigo text counts, not only greys).
  const text = usable
    .filter((s) => s !== bg && s.share >= 0.005)
    .sort((a, b) => contrastRatio(b.color, bg.color) - contrastRatio(a.color, bg.color))[0];
  const hasText = !!text && contrastRatio(text.color, bg.color) >= 4.5 && chroma(text.color) < 0.12;
  const others = usable.filter((s) => s !== bg && !(hasText && s === text));
  const neutrals = others.filter((s) => chroma(s.color) < 0.06);
  const colorful = others.filter((s) => chroma(s.color) >= 0.06);
  if (hasText) {
    set('foreground', text, `highest-contrast colour (${pct(text.share)})`, 0.6);
    // Secondary text: a neutral between the background and the text.
    const fgContrast = contrastRatio(text.color, bg.color);
    const secondary = neutrals
      .filter((s) => {
        const c = contrastRatio(s.color, bg.color);
        return c >= 2.5 && c < fgContrast * 0.85;
      })
      .sort((a, b) => b.share - a.share)[0];
    if (secondary)
      set('mutedForeground', secondary, `mid-contrast neutral (${pct(secondary.share)})`, 0.4);
  }

  // Surfaces: neutrals close to the background, with area.
  const near = neutrals
    .filter((s) => s.share >= 0.02)
    .map((s) => ({ s, d: deltaE(s.color, bg.color) }))
    .filter(({ d }) => d >= 1 && d <= 12)
    .sort((a, b) => b.s.share - a.s.share);
  if (near[0])
    set('surface', near[0].s, `neutral near the background (${pct(near[0].s.share)})`, 0.5);
  if (near[1])
    set('muted', near[1].s, `second neutral near the background (${pct(near[1].s.share)})`, 0.4);

  // Accent: colourful, with area; score favours chroma, then share.
  const accent = colorful
    .filter((s) => s.share >= 0.003)
    .sort((a, b) => chroma(b.color) * Math.sqrt(b.share) - chroma(a.color) * Math.sqrt(a.share))[0];
  if (accent) set('primary', accent, `most colourful swatch (${pct(accent.share)})`, 0.6);

  const red = colorful.find((s) => {
    const { h, c } = toOklch(s.color);
    return s !== accent && c >= 0.12 && (h <= 40 || h >= 350);
  });
  if (red) set('danger', red, `red swatch (${pct(red.share)})`, 0.4);

  return { colors: { [dark ? 'dark' : 'light']: found }, defaultMode: dark ? 'dark' : 'light' };
}

/** Palette and role observations for RGBA pixels, with the report notes that explain them. */
export function imageObservations(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  colors = 12,
): { obs: Observations; notes: string[] } {
  const swatches = quantize(rgba, width, height, { colors });
  return {
    obs: observationsFromPalette(swatches),
    notes: [
      `Palette (${swatches.length} colours): ${swatches
        .slice(0, 8)
        .map((s) => `${toHex(s.color)} ${Math.round(s.share * 100)}%`)
        .join(', ')}.`,
      'An image shows colours only: fonts, sizes, radii, spacing, shadows and motion come from the base theme unless AI refinement filled them.',
    ],
  };
}

/**
 * Browser-safe image extraction: RGBA pixels (for example canvas `ImageData`) to a theme and
 * report, without AI. `extractFromImage` is the Node version (files, decoding, optional AI).
 */
export function themeFromPixels(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: BuildOptions & { ref?: string; colors?: number } = {},
): ExtractResult {
  const { obs, notes } = imageObservations(rgba, width, height, options.colors);
  const { theme, report } = buildTheme(
    obs,
    { kind: 'image', ref: options.ref ?? '(pixels)', notes },
    options,
  );
  return {
    theme,
    report: { ...report, ai: { used: false, note: 'AI refinement not available here.' } },
  };
}
