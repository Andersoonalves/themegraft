// Optional colour roles computed from the required ones (ADR 0021): present in every complete
// theme, readable at WCAG AA, kept when a theme sets them, overridable.
import { describe, expect, it } from 'vitest';
import ember010 from './__fixtures__/ember-0.1.0.json' with { type: 'json' };
import { themeFromColor } from './brand.js';
import { contrastRatio, mix, parseColor, type Rgb } from './color.js';
import { cssVarName, cssVariables } from './compile.js';
import { DERIVED_COLORS } from './derived-colors.js';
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
