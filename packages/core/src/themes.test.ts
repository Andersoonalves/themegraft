import { describe, expect, it } from 'vitest';
import { CONTRAST_PAIRS, REQUIRED_TOKENS } from './constants.js';
import { resolveTheme } from './resolve.js';
import { themeJsonSchema } from './schema.js';
import { OFFICIAL_THEME_IDS, loadOfficialTheme } from './test-fixtures.js';

// WCAG 2.2 relative luminance and contrast ratio, for opaque #rrggbb colors.
function luminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Contrast check needs an opaque #rrggbb color, got ${hex}`);
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('contrastRatio', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

describe.each(OFFICIAL_THEME_IDS)('official theme %s', (id) => {
  const resolved = resolveTheme(loadOfficialTheme(id));
  const color = (path: string, mode: string) =>
    resolved.tokens.find((t) => t.path === path)?.values[mode as 'light'] as string;

  it('declares light and dark and covers the contract', () => {
    expect([...resolved.modes].sort()).toEqual(['dark', 'light']);
    const paths = new Set(resolved.tokens.map((t) => t.path));
    expect(REQUIRED_TOKENS.filter((p) => !paths.has(p))).toEqual([]);
  });

  for (const mode of ['light', 'dark']) {
    it.each(CONTRAST_PAIRS.map((p) => [p.foreground, p.background, p.min] as const))(
      `${mode}: %s on %s meets %s:1 (WCAG 2.2 AA)`,
      (fg, bg, min) => {
        expect(contrastRatio(color(fg, mode), color(bg, mode))).toBeGreaterThanOrEqual(min);
      },
    );
  }
});

describe('themeJsonSchema', () => {
  it('describes the theme file with the required metadata', () => {
    const schema = themeJsonSchema() as {
      required: string[];
      properties: Record<string, { properties: Record<string, { required: string[] }> }>;
    };
    expect(schema.required).toContain('$extensions');
    expect(schema.properties.$extensions!.properties['dev.themegraft']!.required).toEqual([
      'contract',
      'id',
      'name',
      'version',
      'modes',
    ]);
  });
});
