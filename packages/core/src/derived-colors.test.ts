// Optional colour roles computed from the required ones (ADR 0021): present in every complete
// theme, readable at WCAG AA, kept when a theme sets them, overridable.
import { describe, expect, it } from 'vitest';
import ember010 from './__fixtures__/ember-0.1.0.json' with { type: 'json' };
import { THEME_VARIANTS, themeFromColor } from './brand.js';
import { contrastRatio, mix, parseColor, type CvdKind, type Rgb } from './color.js';
import { cssVarName, cssVariables } from './compile.js';
import {
  CHART_MIN_CONTRAST,
  CHART_SIZE,
  DERIVED_COLORS,
  VISION_MIN_DISTANCE,
  VISION_VARIANTS,
  cvdDistance,
  distinctOrder,
} from './derived-colors.js';
import { resolveTheme } from './resolve.js';
import { OFFICIAL_THEME_IDS, loadOfficialTheme } from './test-fixtures.js';
import { validateTheme } from './validate.js';

describe('derived colours', () => {
  const pairs: [string, string][] = [
    ['color.infoForeground', 'color.info'],
    ['color.secondaryFillForeground', 'color.secondaryFill'],
    ['color.successSubtleForeground', 'color.successSubtle'],
    ['color.warningSubtleForeground', 'color.warningSubtle'],
    ['color.dangerSubtleForeground', 'color.dangerSubtle'],
    ['color.infoSubtleForeground', 'color.infoSubtle'],
    ['color.text2', 'color.background'],
    ['color.text2', 'color.surface'],
    ['color.text2', 'color.surface2'],
    ['color.text3', 'color.background'],
    ['color.text3', 'color.surface'],
    ['color.text3', 'color.surface2'],
    ['color.inverseForeground', 'color.inverseSurface'],
    ['nav.foreground', 'nav.background'],
    ['nav.mutedForeground', 'nav.background'],
    ['color.selectionForeground', 'color.selection'],
  ];
  const rgb = (v: Record<string, string>, path: string) => parseColor(v[cssVarName(path)]!)!;
  const check = (label: string, theme: unknown) => {
    const resolved = resolveTheme(theme);
    for (const mode of resolved.modes) {
      const v = cssVariables(resolved, mode);
      for (const d of DERIVED_COLORS)
        expect(v, `${label} ${mode}`).toHaveProperty(cssVarName(d.path));
      for (const [fg, bg] of pairs) {
        const ratio = contrastRatio(rgb(v, fg), rgb(v, bg));
        expect(ratio, `${label} ${mode}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
      // Scrollbar thumb is a visible control on its track (WCAG 1.4.11).
      expect(
        contrastRatio(rgb(v, 'color.scrollbarThumb'), rgb(v, 'color.scrollbarTrack')),
      ).toBeGreaterThanOrEqual(3);
      // Sidebar presets mix text into the fill: the muted text must still read (sRGB estimate).
      const inverse = rgb(v, 'color.inverseSurface');
      const muted = mix(inverse, rgb(v, 'color.inverseForeground'), 0.8);
      expect(contrastRatio(muted, inverse), `${label} ${mode} inverse nav`).toBeGreaterThanOrEqual(
        4.5,
      );
      const primary: Rgb = rgb(v, 'color.primary');
      const onBrand = mix(primary, rgb(v, 'color.primaryForeground'), 0.85);
      expect(contrastRatio(onBrand, primary), `${label} ${mode} brand nav`).toBeGreaterThanOrEqual(
        3,
      );
    }
  };

  it.each(OFFICIAL_THEME_IDS)('are filled and read at AA in the official theme %s', (id) => {
    check(id, loadOfficialTheme(id));
  });

  it('are filled for a 0.1.0 theme and for generated themes', () => {
    check('ember 0.1.0', ember010);
    for (const color of ['#6d5efc', '#e11d48', '#facc15', '#0f766e', '#111111', '#f5f5f5']) {
      const theme = themeFromColor(color);
      expect(validateTheme(theme, { strict: true }).ok).toBe(true);
      check(color, theme);
    }
  });

  it('keep what a theme sets, and can be overridden', () => {
    const theme = loadOfficialTheme('minimal') as Record<string, Record<string, unknown>>;
    theme['color']!['info'] = { $type: 'color', $value: '#0055ff' };
    const v = cssVariables(resolveTheme(theme));
    expect(v['--tg-color-info']).toBe('#0055ff');
    expect(
      contrastRatio(parseColor(v['--tg-color-info-foreground']!)!, parseColor('#0055ff')!),
    ).toBeGreaterThanOrEqual(4.5);
    const o = cssVariables(resolveTheme(ember010, { overrides: { 'color.surface2': '#ff00ff' } }));
    expect(o['--tg-color-surface2']).toBe('#ff00ff');
  });
});

// Deterministic pseudo-random colours (no Math.random: a failure must be reproducible).
function* colours(count: number, seed = 42) {
  let s = seed;
  for (let i = 0; i < count; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    yield `#${(s & 0xffffff).toString(16).padStart(6, '0')}`;
  }
}

describe('chart colours and colour-vision variants (ADR 0024)', () => {
  const themes: [string, unknown][] = [
    ...OFFICIAL_THEME_IDS.map((id) => [id, loadOfficialTheme(id)] as [string, unknown]),
    ['ember 0.1.0', ember010],
    ...[...colours(500)].map(
      (hex, i) =>
        [hex, themeFromColor(hex, { variant: THEME_VARIANTS[i % 4]! })] as [string, unknown],
    ),
  ];
  // Smallest value seen across every theme and mode, reported in the failure message.
  const lowest: Record<string, number> = {};
  const atLeast = (key: string, value: number, min: number, label: string) => {
    lowest[key] = Math.min(lowest[key] ?? Infinity, value);
    if (value < min) throw new Error(`${label} ${key}: ${value.toFixed(2)} < ${min}`);
  };
  const STATUS_PAIRS = [
    ['success', 'danger'],
    ['success', 'warning'],
    ['danger', 'warning'],
  ] as const;

  it('hold contrast and stay distinct, for official, 0.1.0 and 500 generated themes', () => {
    for (const [label, theme] of themes) {
      const resolved = resolveTheme(theme);
      for (const mode of resolved.modes) {
        const v = cssVariables(resolved, mode);
        const get = (path: string): Rgb => parseColor(v[cssVarName(path)]!)!;
        const chart = (group = '') =>
          Array.from({ length: CHART_SIZE }, (_, i) => get(`color.${group}chart.${i + 1}`));
        const neighbours = (cs: Rgb[], kinds: readonly CvdKind[] = []) =>
          Math.min(...cs.slice(1).map((c, i) => cvdDistance(cs[i]!, c, kinds)));
        const where = `${label} ${mode}`;
        const surface = get('color.surface');
        for (const c of chart()) {
          atLeast('chart contrast', contrastRatio(c, surface), CHART_MIN_CONTRAST, where);
        }
        atLeast('chart neighbours ΔE', neighbours(chart()), 20, where);
        for (const [variant, { kinds }] of Object.entries(VISION_VARIANTS)) {
          const reordered = chart(`${variant}.`);
          // Same colours, new order, neighbours distinct for that vision.
          expect(new Set(reordered.map((c) => JSON.stringify(c)))).toEqual(
            new Set(chart().map((c) => JSON.stringify(c))),
          );
          atLeast(`${variant} chart neighbours ΔE`, neighbours(reordered, kinds), 12, where);
          for (const s of ['success', 'danger', 'warning']) {
            const fill = get(`color.${variant}.${s}`);
            atLeast(
              'CVD fill text',
              contrastRatio(get(`color.${variant}.${s}Foreground`), fill),
              4.5,
              where,
            );
            const subtle = get(`color.${variant}.${s}Subtle`);
            const subtleText = get(`color.${variant}.${s}SubtleForeground`);
            atLeast('CVD subtle text', contrastRatio(subtleText, subtle), 4.5, where);
          }
          for (const [a, b] of STATUS_PAIRS) {
            const d = cvdDistance(
              get(`color.${variant}.${a}`),
              get(`color.${variant}.${b}`),
              kinds,
            );
            atLeast(`${variant} status ΔE`, d, VISION_MIN_DISTANCE, `${where} ${a}/${b}`);
          }
        }
      }
    }
    // The numbers ADR 0024 quotes; printed so a change in the palette shows up in the log.
    console.info('ADR 0024 lowest values:', JSON.stringify(lowest));
  });

  it('separate red/green statuses that the default palette lets protans and deutans confuse', () => {
    const v = cssVariables(resolveTheme(loadOfficialTheme('ember')));
    const get = (path: string) => parseColor(v[cssVarName(path)]!)!;
    const kinds = VISION_VARIANTS.protanDeutan.kinds;
    const before = cvdDistance(get('color.success'), get('color.danger'), kinds);
    const after = cvdDistance(
      get('color.protanDeutan.success'),
      get('color.protanDeutan.danger'),
      kinds,
    );
    expect(before).toBeLessThan(10);
    expect(after).toBeGreaterThan(before * 2);
  });

  it('keep chart colours a theme sets, and reorder those', () => {
    const theme = loadOfficialTheme('minimal') as Record<string, Record<string, unknown>>;
    theme['color']!['chart'] = { '1': { $type: 'color', $value: '#d00000' } };
    const v = cssVariables(resolveTheme(theme));
    expect(v['--tg-color-chart-1']).toBe('#d00000');
    expect(v['--tg-color-protan-deutan-chart-1']).toBe('#d00000');
  });

  it('order colours so the first stays first and neighbours are far apart', () => {
    const grey = (l: number) => ({ r: l, g: l, b: l, a: 1 });
    expect(distinctOrder([grey(0), grey(10), grey(250), grey(240)], [])).toEqual([0, 2, 1, 3]);
    expect(distinctOrder([], [])).toEqual([]);
  });
});
