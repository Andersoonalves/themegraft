import { describe, expect, it } from 'vitest';
import minimal from '../../../themes/minimal.json' with { type: 'json' };
import { themeCssFromColor, themeFromColor } from './brand.js';
import { contrastRatio, parseColor } from './color.js';
import { compileCss } from './compile.js';
import { checkContrast } from './contrast.js';
import { CONTRAST_PAIRS, REQUIRED_TOKENS } from './constants.js';
import { resolveTheme } from './resolve.js';
import { validateTheme } from './validate.js';

// Deterministic pseudo-random colours (no Math.random: a failure must be reproducible).
function* colours(count: number, seed = 42) {
  let s = seed;
  for (let i = 0; i < count; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    yield `#${(s & 0xffffff).toString(16).padStart(6, '0')}`;
  }
}
const EDGE = ['#000000', '#ffffff', '#808080', '#777777', '#ffff00', '#00ff00', '#0000ff', '#f0f'];

describe('themeFromColor', () => {
  it('is deterministic', () => {
    expect(themeFromColor('#7c3aed')).toEqual(themeFromColor('#7c3aed'));
    expect(themeCssFromColor('#7c3aed')).toBe(themeCssFromColor('#7C3AED'));
  });

  it('gives a strict-valid, contract-complete theme with light and dark', () => {
    const theme = themeFromColor('#0ea5e9', { id: 'acme', name: 'Acme' });
    const result = validateTheme(theme, { strict: true });
    expect(result.ok && result.warnings).toEqual([]);
    const resolved = resolveTheme(theme);
    expect(resolved.id).toBe('acme');
    expect(resolved.modes).toEqual(['light', 'dark']);
    const paths = resolved.tokens.map((t) => t.path);
    for (const required of REQUIRED_TOKENS) expect(paths).toContain(required);
  });

  it('passes the same contract contrast check the authoring rail uses', () => {
    for (const color of [...EDGE, ...colours(25)]) {
      const failing = checkContrast(resolveTheme(themeFromColor(color))).filter((c) => !c.pass);
      expect(failing, color).toEqual([]);
    }
  });

  it('compiles to the same CSS with or without the validator', () => {
    const theme = themeFromColor('#e11d48');
    expect(themeCssFromColor('#e11d48')).toBe(compileCss(resolveTheme(theme), { minify: true }));
  });

  it('keeps the brand colour as primary when its text already reads', () => {
    const primary = resolveTheme(themeFromColor('#1d4ed8')).tokens.find(
      (t) => t.path === 'color.primary',
    );
    expect(primary?.values.light).toBe('#1d4ed8');
  });

  it('meets WCAG AA on every contract pair, in both modes, for 500 colours', () => {
    for (const hex of [...EDGE, ...colours(500)]) {
      const resolved = resolveTheme(themeFromColor(hex));
      const value = (path: string, mode: 'light' | 'dark') =>
        parseColor(resolved.tokens.find((t) => t.path === path)!.values[mode] as string)!;
      for (const mode of ['light', 'dark'] as const) {
        for (const pair of [
          ...CONTRAST_PAIRS,
          { foreground: 'color.successForeground', background: 'color.success', min: 4.5 },
          { foreground: 'color.warningForeground', background: 'color.warning', min: 4.5 },
        ]) {
          const ratio = contrastRatio(value(pair.foreground, mode), value(pair.background, mode));
          if (ratio < pair.min) throw new Error(`${hex} ${mode} ${pair.foreground}: ${ratio}`);
        }
      }
    }
  });

  it('copies every non-colour token of the official minimal theme', () => {
    // Colour-typed tokens (input.background…) follow the generated palette; their paths match.
    const sorted = (theme: unknown) =>
      resolveTheme(theme)
        .tokens.filter((t) => !t.path.startsWith('color.'))
        .sort((a, b) => a.path.localeCompare(b.path))
        .map((t) => [t.path, t.type, t.type === 'color' ? null : t.values]);
    expect(sorted(themeFromColor('#7c3aed'))).toEqual(sorted(minimal));
  });

  it('rejects input that is not a colour or an invalid id', () => {
    expect(() => themeFromColor('purple')).toThrow(/not a colour/);
    expect(() => themeFromColor('#123456', { id: 'Bad Id' })).toThrow(/Invalid theme id/);
  });
});
