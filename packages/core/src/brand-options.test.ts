// Advanced generator (ADR 0024): neutral, contrast, variant and saturation keep every guarantee
// of `themeFromColor`, on 500 seeded colours in each variant × contrast combination; and the
// custom sidebar colour reads at AA.
import { describe, expect, it } from 'vitest';
import {
  NAV_COLOR_TOKENS,
  THEME_CONTRAST_LEVELS,
  THEME_VARIANTS,
  navColorTokens,
  themeFromColor,
  type ThemeContrast,
  type ThemeFromColorOptions,
} from './brand.js';
import { contrastRatio, parseColor, toOklch, type Rgb } from './color.js';
import { CONTRAST_PAIRS, EXTENSION_KEY } from './constants.js';
import { VISION_VARIANTS } from './derived-colors.js';
import { resolveTheme } from './resolve.js';
import { validateTheme } from './validate.js';

// Deterministic pseudo-random numbers (a failure must be reproducible).
function* seeds(count: number, seed = 7) {
  let s = seed;
  for (let i = 0; i < count; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const a = s;
    s = (s * 1664525 + 1013904223) >>> 0;
    yield { i, brand: hex(a), other: hex(s), unit: (s >>> 8) / 0x1000000 };
  }
}
const hex = (n: number) => `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;

type Doc = Record<string, unknown>;
/** A token's value in one mode, read straight from the generated document. */
function colour(doc: Doc, path: string, mode: 'light' | 'dark'): Rgb {
  let node: unknown = doc;
  for (const s of path.split('.')) node = (node as Doc)[s];
  const token = node as {
    $value: string;
    $extensions?: Record<string, { mode: { dark: string } }>;
  };
  const value =
    mode === 'dark'
      ? (token.$extensions?.[EXTENSION_KEY]?.mode.dark ?? token.$value)
      : token.$value;
  return parseColor(value)!;
}

const TEXT_PAIRS: [string, string][] = [
  ...CONTRAST_PAIRS.filter((p) => p.min >= 4.5).map(
    (p) => [p.foreground, p.background] as [string, string],
  ),
  ['color.successForeground', 'color.success'],
  ['color.warningForeground', 'color.warning'],
  ['color.infoForeground', 'color.info'],
  ['color.secondaryFillForeground', 'color.secondaryFill'],
  ...['success', 'warning', 'danger', 'info'].map(
    (s) => [`color.${s}SubtleForeground`, `color.${s}Subtle`] as [string, string],
  ),
  ...['background', 'surface', 'surface2'].flatMap((bg) => [
    [`color.text2`, `color.${bg}`] as [string, string],
    [`color.text3`, `color.${bg}`] as [string, string],
  ]),
  ['color.inverseForeground', 'color.inverseSurface'],
  ...Object.keys(VISION_VARIANTS).flatMap((v) =>
    ['success', 'danger', 'warning'].flatMap((s) => [
      [`color.${v}.${s}Foreground`, `color.${v}.${s}`] as [string, string],
      [`color.${v}.${s}SubtleForeground`, `color.${v}.${s}Subtle`] as [string, string],
    ]),
  ),
];

describe('themeFromColor options', () => {
  const combos = THEME_VARIANTS.flatMap((variant) =>
    (Object.keys(THEME_CONTRAST_LEVELS) as ThemeContrast[]).map((contrast) => ({
      variant,
      contrast,
    })),
  );

  it.each(combos)(
    'reaches the contrast level on every text pair for 500 colours ($variant, $contrast)',
    ({ variant, contrast }) => {
      const { text, ui } = THEME_CONTRAST_LEVELS[contrast];
      let lowest = Infinity;
      for (const { i, brand, other, unit } of seeds(500)) {
        // Every third seed brings its own neutral; saturation sweeps 0–2.
        const options: ThemeFromColorOptions = {
          variant,
          contrast,
          saturation: Math.round(unit * 200) / 100,
          ...(i % 3 === 0 ? { neutral: other } : {}),
        };
        const doc = themeFromColor(brand, options) as unknown as Doc;
        for (const mode of ['light', 'dark'] as const) {
          const ratio = (fg: string, bg: string) =>
            contrastRatio(colour(doc, fg, mode), colour(doc, bg, mode));
          for (const [fg, bg] of TEXT_PAIRS) {
            const r = ratio(fg, bg);
            lowest = Math.min(lowest, r);
            if (r < text)
              throw new Error(`${brand} ${JSON.stringify(options)} ${mode} ${fg}: ${r}`);
          }
          expect(ratio('color.focusRing', 'color.background')).toBeGreaterThanOrEqual(ui);
          if (contrast === 'high') {
            expect(ratio('color.border', 'color.surface')).toBeGreaterThanOrEqual(3);
            expect(ratio('color.border', 'color.background')).toBeGreaterThanOrEqual(3);
          }
        }
      }
      expect(lowest).toBeGreaterThanOrEqual(text);
    },
  );

  it('keeps the default output when the options are the defaults', () => {
    expect(
      themeFromColor('#7c3aed', { variant: 'tonal', contrast: 'standard', saturation: 1 }),
    ).toEqual(themeFromColor('#7c3aed'));
  });

  it('gives strict-valid themes in every variant', () => {
    for (const variant of THEME_VARIANTS) {
      const theme = themeFromColor('#0ea5e9', { variant, contrast: 'high', neutral: '#78716c' });
      expect(validateTheme(theme, { strict: true }).ok, variant).toBe(true);
    }
  });

  it('shapes the palette as documented', () => {
    const get = (options: ThemeFromColorOptions, path: string, mode: 'light' | 'dark' = 'light') =>
      toOklch(colour(themeFromColor('#2563eb', options) as unknown as Doc, path, mode));
    // mono: a grey primary; neutral and mono: untinted greys.
    expect(get({ variant: 'mono' }, 'color.primary').c).toBeLessThan(0.01);
    expect(get({ variant: 'mono' }, 'color.primary', 'dark').c).toBeLessThan(0.01);
    expect(get({ variant: 'neutral' }, 'color.background').c).toBeLessThan(0.002);
    expect(get({ variant: 'neutral' }, 'color.primary').c).toBeLessThanOrEqual(0.065);
    // vibrant: richer brand and neutrals than tonal.
    expect(get({ variant: 'vibrant' }, 'color.muted').c).toBeGreaterThan(get({}, 'color.muted').c);
    expect(get({ variant: 'vibrant' }, 'color.accent').c).toBeGreaterThanOrEqual(
      get({}, 'color.accent').c,
    );
    // saturation 0: a grey primary; neutral: its hue in the neutrals.
    expect(get({ saturation: 0 }, 'color.primary').c).toBeLessThan(0.01);
    const warm = get({ neutral: '#a16207' }, 'color.muted');
    expect(Math.abs(warm.h - toOklch(parseColor('#a16207')!).h)).toBeLessThan(10);
    // high contrast: darker body text than standard.
    expect(get({ contrast: 'high' }, 'color.mutedForeground').l).toBeLessThan(
      get({}, 'color.mutedForeground').l,
    );
  });

  it('rejects options it does not know', () => {
    expect(() => themeFromColor('#123456', { neutral: 'grey' })).toThrow(/neutral/);
    expect(() => themeFromColor('#123456', { contrast: 'max' as never })).toThrow(/contrast/);
    expect(() => themeFromColor('#123456', { variant: 'loud' as never })).toThrow(/variant/);
    expect(() => themeFromColor('#123456', { saturation: 3 })).toThrow(/saturation/);
    expect(() => themeFromColor('#123456', { saturation: Number.NaN })).toThrow(/saturation/);
  });

  it('resolves like any theme', () => {
    const resolved = resolveTheme(themeFromColor('#e11d48', { variant: 'vibrant' }));
    expect(resolved.tokens.some((t) => t.path === 'color.chart.8')).toBe(true);
  });
});

describe('navColorTokens', () => {
  it('reads at AA on any sidebar colour (500 colours)', () => {
    for (const { brand } of seeds(500)) {
      const t = navColorTokens(brand);
      const c = (path: (typeof NAV_COLOR_TOKENS)[number]) => parseColor(t[path])!;
      const check = (
        fg: (typeof NAV_COLOR_TOKENS)[number],
        bg: (typeof NAV_COLOR_TOKENS)[number],
        min = 4.5,
      ) => {
        const r = contrastRatio(c(fg), c(bg));
        if (r < min) throw new Error(`${brand} ${fg} on ${bg}: ${r}`);
      };
      expect(t['nav.background']).toBe(brand);
      for (const bg of ['nav.background', 'nav.hoverBackground', 'nav.activeBackground'] as const)
        check('nav.foreground', bg);
      check('nav.mutedForeground', 'nav.background');
      check('nav.mutedForeground', 'nav.hoverBackground');
      check('nav.activeForeground', 'nav.activeBackground');
      check('nav.activeIndicator', 'nav.activeBackground', 3);
    }
  });

  it('returns every sidebar colour token and rejects non-colours', () => {
    expect(Object.keys(navColorTokens('#0f172a'))).toEqual([...NAV_COLOR_TOKENS]);
    expect(() => navColorTokens('navy')).toThrow(/not a colour/);
  });
});
