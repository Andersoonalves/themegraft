// The `contrast` axis (ADR 0022) mixes theme variables with CSS `color-mix(in oklab)`. This test
// replays that mix on every official theme, in both modes, and checks WCAG 2.2 AA.
import { describe, expect, it } from 'vitest';
import { AXES } from './axes.js';
import { contrastRatio, fromOklch, parseColor, toOklch, type Rgb } from './color.js';
import { cssVarName, cssVariables } from './compile.js';
import { CONTRAST_PAIRS } from './constants.js';
import { resolveTheme } from './resolve.js';
import { OFFICIAL_THEMES } from './themes.js';

const lab = (c: Rgb) => {
  const { l, c: ch, h } = toOklch(c);
  const r = (h * Math.PI) / 180;
  return [l, ch * Math.cos(r), ch * Math.sin(r)] as const;
};
// `color-mix(in oklab, a p%, b)` for opaque colours.
const mixOklab = (a: Rgb, p: number, b: Rgb): Rgb => {
  const [x, y] = [lab(a), lab(b)];
  const [l, A, B] = x.map((v, i) => v * p + y[i]! * (1 - p)) as [number, number, number];
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return fromOklch({ l, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h });
};

/** Colours of one theme and mode with a preset applied, evaluated like the browser would. */
function withPreset(vars: Record<string, string>, preset: Record<string, string>) {
  const color = (name: string) => parseColor(vars[name]!)!;
  const out: Record<string, Rgb> = {};
  const value = (css: string): Rgb => {
    const ref = /^\{([\w.]+)\}$/.exec(css)?.[1];
    if (ref) return out[cssVarName(ref)] ?? color(cssVarName(ref));
    const m = /^color-mix\(in oklab, \{([\w.]+)\} (\d+)%, \{([\w.]+)\}\)$/.exec(css);
    if (!m) throw new Error(`Unexpected preset value ${css}`);
    return mixOklab(color(cssVarName(m[1]!)), Number(m[2]) / 100, color(cssVarName(m[3]!)));
  };
  for (const [path, css] of Object.entries(preset)) {
    if (path.startsWith('color.')) out[cssVarName(path)] = value(css);
  }
  return (path: string) => out[cssVarName(path)] ?? color(cssVarName(path));
}

const colorsOnly = (preset: Record<string, string>) =>
  Object.fromEntries(Object.entries(preset).filter(([p]) => p.startsWith('color.')));

describe('contrast axis', () => {
  for (const [id, doc] of Object.entries(OFFICIAL_THEMES)) {
    const theme = resolveTheme(doc);
    for (const mode of theme.modes) {
      it(`keeps AA and raises text contrast in ${id} (${mode})`, () => {
        const vars = cssVariables(theme, mode);
        const before = withPreset(vars, {});
        const more = withPreset(vars, colorsOnly(AXES.contrast.presets.more));
        // The contract pairs still meet AA.
        for (const pair of CONTRAST_PAIRS) {
          expect(
            contrastRatio(more(pair.foreground), more(pair.background)),
            `${pair.foreground} on ${pair.background}`,
          ).toBeGreaterThanOrEqual(pair.min);
        }
        // Secondary text reads at AA on every surface level and never loses contrast.
        for (const fg of ['color.mutedForeground', 'color.text2', 'color.text3']) {
          for (const bg of ['color.background', 'color.surface', 'color.surface2', 'color.muted']) {
            const ratio = contrastRatio(more(fg), more(bg));
            expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
            expect(ratio + 0.01).toBeGreaterThanOrEqual(contrastRatio(before(fg), before(bg)));
          }
        }
        // Borders become visible boundaries (WCAG 1.4.11).
        for (const bg of ['color.background', 'color.surface']) {
          expect(contrastRatio(more('color.border'), more(bg))).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }
});
