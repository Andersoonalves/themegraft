// WCAG contrast of the contract pairs (CONTRAST_PAIRS): measure them on a resolved theme, and move
// foregrounds until they pass. Shared by @themegraft/extract, the CLI and the MCP server.
import {
  composite,
  contrastRatio,
  isDark,
  parseColor,
  readableOn,
  toHex,
  toOklch,
  withLightness,
  type Rgb,
} from './color.js';
import { CONTRAST_PAIRS } from './constants.js';
import type { ResolvedTheme, ThemeMode } from './types.js';

/** One contract pair measured in one mode. `ratio` is absent when a token is missing. */
export interface ContrastCheck {
  mode: ThemeMode;
  foreground: string;
  background: string;
  min: number;
  pass: boolean;
  ratio?: number;
  foregroundValue?: string;
  backgroundValue?: string;
  /** Why the pair could not be measured. */
  missing?: string;
}

/** A foreground moved so that its pair meets `min`. */
export interface ContrastFix {
  mode: ThemeMode;
  token: string;
  against: string;
  from: string;
  to: string;
  ratioBefore: number;
  ratioAfter: number;
  min: number;
}

const round = (v: number) => Number(v.toFixed(2));

/** A resolved `color` value (hex string or `{ colorSpace: 'srgb', components }`) as RGB. */
export function colorToRgb(value: unknown): Rgb | undefined {
  if (typeof value === 'string') return parseColor(value);
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as { colorSpace?: unknown; components?: unknown; alpha?: unknown };
  if (v.colorSpace !== 'srgb' || !Array.isArray(v.components)) return undefined;
  const [r, g, b] = (v.components as number[]).map((c) => c * 255);
  if ([r, g, b].some((c) => typeof c !== 'number' || Number.isNaN(c))) return undefined;
  return { r: r!, g: g!, b: b!, a: typeof v.alpha === 'number' ? v.alpha : 1 };
}

/** Moves `fg` in OKLCH lightness until it reaches `min` contrast on `bg`. */
export function pushContrast(fg: Rgb, bg: Rgb, min: number): Rgb {
  const target = min + 0.02;
  if (contrastRatio(fg, bg) >= target) return fg;
  const { l } = toOklch(fg);
  for (const dir of isDark(bg) ? [1, -1] : [-1, 1]) {
    for (let next = l + dir * 0.01; next >= 0 && next <= 1; next += dir * 0.01) {
      const c = withLightness(fg, next);
      if (contrastRatio(c, bg) >= target) return c;
    }
  }
  return readableOn(bg);
}

/**
 * Makes every contract pair meet its minimum by moving the foreground side, so backgrounds (brand
 * colours) stay as given. `colors` maps token paths to colours of one mode; it is mutated. Pairs
 * with a token missing from `colors` are skipped. Returns what changed, in order.
 */
export function fixContrastPairs(colors: Record<string, Rgb>, mode: ThemeMode): ContrastFix[] {
  const changes: ContrastFix[] = [];
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const pair of CONTRAST_PAIRS) {
      const fg = colors[pair.foreground];
      const bg = colors[pair.background];
      if (!fg || !bg) continue;
      const before = contrastRatio(fg, bg);
      if (before >= pair.min) continue;
      const next = pushContrast(fg, bg, pair.min);
      changes.push({
        mode,
        token: pair.foreground,
        against: pair.background,
        from: toHex(fg),
        to: toHex(next),
        ratioBefore: round(before),
        ratioAfter: round(contrastRatio(next, bg)),
        min: pair.min,
      });
      colors[pair.foreground] = next;
      changed = true;
    }
    if (!changed) break;
  }
  return changes;
}

/** The colours of the contract pairs in one mode, by token path; translucent ones over the background. */
export function pairColors(theme: ResolvedTheme, mode: ThemeMode): Record<string, Rgb> {
  const byPath = new Map(theme.tokens.map((t) => [t.path, t]));
  const out: Record<string, Rgb> = {};
  const page = colorToRgb(byPath.get('color.background')?.values[mode]);
  for (const pair of CONTRAST_PAIRS) {
    for (const path of [pair.foreground, pair.background]) {
      const token = byPath.get(path);
      const rgb = token?.type === 'color' ? colorToRgb(token.values[mode]) : undefined;
      if (rgb) out[path] = (rgb.a ?? 1) < 1 && page ? composite(rgb, page) : rgb;
    }
  }
  return out;
}

/**
 * Measures every contract pair (CONTRAST_PAIRS) in every mode of a resolved theme. A translucent
 * colour is measured over `color.background`.
 */
export function checkContrast(theme: ResolvedTheme): ContrastCheck[] {
  const checks: ContrastCheck[] = [];
  for (const mode of theme.modes) {
    const colors = pairColors(theme, mode);
    for (const pair of CONTRAST_PAIRS) {
      const base = {
        mode,
        foreground: pair.foreground,
        background: pair.background,
        min: pair.min,
      };
      const fg = colors[pair.foreground];
      const bg = colors[pair.background];
      if (!fg || !bg) {
        const absent = [pair.foreground, pair.background].filter((p) => !colors[p]);
        checks.push({ ...base, pass: false, missing: `No colour for ${absent.join(' and ')}.` });
        continue;
      }
      const ratio = contrastRatio(fg, bg);
      checks.push({
        ...base,
        pass: ratio >= pair.min,
        ratio: Math.floor(ratio * 100) / 100,
        foregroundValue: toHex(fg),
        backgroundValue: toHex(bg),
      });
    }
  }
  return checks;
}
