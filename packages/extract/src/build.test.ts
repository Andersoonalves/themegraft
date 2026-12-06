import { REQUIRED_TOKENS, resolveTheme, validateTheme } from '@themegraft/core';
import { describe, expect, it } from 'vitest';
import { buildTheme, cleanFontStack, fixContrast, slugify } from './build.js';
import { contrastRatio, isDark, parseColor, type Rgb } from './color.js';
import { expectAccessible } from './test-fixtures.js';
import { COLOR_ROLES, type ColorRole, type Observations } from './types.js';

const c = (s: string) => parseColor(s)!;
const src = { kind: 'image' as const, ref: 'test' };

describe('buildTheme', () => {
  it('builds a contract-complete, valid theme from nothing (base theme only)', () => {
    const { theme, report } = buildTheme({ colors: {} }, src, { name: 'Empty' });
    expect(validateTheme(theme, { strict: true }).ok).toBe(true);
    expect(theme.$extensions['dev.themegraft']).toMatchObject({
      id: 'empty',
      modes: ['light', 'dark'],
    });
    const paths = new Set(report.tokens.map((t) => t.path));
    for (const t of REQUIRED_TOKENS) expect(paths.has(t), t).toBe(true);
    expect(report.notes.join(' ')).toMatch(/No colour could be measured/);
    expectAccessible(theme);
  });

  it('keeps measured colours and derives a dark mode from a light source', () => {
    const obs: Observations = {
      colors: {
        light: {
          background: { value: c('#f8fafc'), source: 'test', confidence: 0.9 },
          foreground: { value: c('#0f172a'), source: 'test', confidence: 0.9 },
          primary: { value: c('#0f766e'), source: 'test', confidence: 0.9 },
        },
      },
      defaultMode: 'light',
    };
    const { theme, report } = buildTheme(obs, src);
    const resolved = resolveTheme(theme);
    const v = (p: string, m: 'light' | 'dark') =>
      resolved.tokens.find((t) => t.path === p)!.values[m];
    expect(v('color.primary', 'light')).toBe('#0f766e');
    // Optional tokens of the base: the accent follows primary, the rest is copied.
    expect(v('color.accent', 'light')).toBe('#0f766e');
    expect(v('color.success', 'light')).toBeDefined();
    expect(v('color.background', 'light')).toBe('#f8fafc');
    expect(isDark(c(v('color.background', 'dark') as string))).toBe(true);
    expect(report.measuredModes).toEqual(['light']);
    const darkBg = report.tokens.find((t) => t.path === 'color.background' && t.mode === 'dark')!;
    expect(darkBg.source).toMatch(/derived for dark/);
    expectAccessible(theme);
  });

  it('marks a dark-first source as defaultMode dark and derives light', () => {
    const obs: Observations = {
      colors: { dark: { background: { value: c('#0b1020'), source: 't', confidence: 0.9 } } },
      defaultMode: 'dark',
    };
    const { theme } = buildTheme(obs, src);
    expect(theme.$extensions['dev.themegraft'].defaultMode).toBe('dark');
    const light = resolveTheme(theme).tokens.find((t) => t.path === 'color.background')!.values
      .light as string;
    expect(isDark(c(light))).toBe(false);
    expectAccessible(theme);
  });

  it('writes typography, shape and shadows from observations', () => {
    const obs: Observations = {
      colors: {},
      fontFamily: { body: { value: ['Verdana', 'sans-serif'], source: 't', confidence: 1 } },
      fontSize: { md: { value: 15, source: 't', confidence: 1 } },
      radius: { sm: { value: 9999, source: 't', confidence: 1 } },
      shadow: {
        md: {
          value: {
            color: { r: 0, g: 0, b: 0, a: 0.1 },
            offsetX: 0,
            offsetY: 4,
            blur: 16,
            spread: 0,
          },
          source: 't',
          confidence: 1,
        },
      },
      spaceUnit: { value: 6, source: 't', confidence: 1 },
    };
    const { theme } = buildTheme(obs, src);
    const t = resolveTheme(theme).tokens;
    const v = (p: string, m: 'light' | 'dark' = 'light') => t.find((x) => x.path === p)!.values[m];
    expect(v('font.family.body')).toEqual(['Verdana', 'sans-serif']);
    expect(v('font.size.md')).toBe('0.9375rem');
    expect(v('radius.sm')).toBe('9999px');
    expect(v('space.1')).toBe('6px');
    expect(v('space.8')).toBe('96px');
    expect(v('shadow.md')).toMatchObject({ color: '#0000001a', offsetY: '4px', blur: '16px' });
    // Same geometry, darker shadow in the derived mode.
    expect(v('shadow.md', 'dark')).toMatchObject({ color: '#00000066', blur: '16px' });
  });
});

describe('fixContrast', () => {
  it('moves only the foreground side and records each change', () => {
    const palette = Object.fromEntries(COLOR_ROLES.map((r) => [r, c('#ffffff')])) as Record<
      ColorRole,
      Rgb
    >;
    Object.assign(palette, {
      foreground: c('#aaaaaa'),
      surfaceForeground: c('#000000'),
      mutedForeground: c('#999999'),
      muted: c('#f3f4f6'),
      primary: c('#facc15'),
      primaryForeground: c('#ffffff'),
      danger: c('#dc2626'),
      dangerForeground: c('#ffffff'),
      focusRing: c('#eeeeee'),
    });
    const changes = fixContrast(palette, 'light');
    expect(palette.primary).toEqual(c('#facc15'));
    expect(changes.map((x) => x.token).sort()).toEqual(
      [
        'color.focusRing',
        'color.foreground',
        'color.mutedForeground',
        'color.primaryForeground',
      ].sort(),
    );
    for (const ch of changes) {
      expect(ch.ratioAfter).toBeGreaterThanOrEqual(ch.min);
      expect(ch.ratioBefore).toBeLessThan(ch.min);
    }
    expect(contrastRatio(palette.mutedForeground, palette.muted)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(palette.mutedForeground, palette.background)).toBeGreaterThanOrEqual(4.5);
    expect(fixContrast(palette, 'light')).toEqual([]);
  });
});

describe('helpers', () => {
  it('slugifies names into theme ids', () => {
    expect(slugify('Acme Clinic — Home')).toBe('acme-clinic-home');
    expect(slugify('Café Açaí')).toBe('cafe-acai');
    expect(slugify('!!!')).toBe('extracted');
  });

  it('keeps only safe font names', () => {
    expect(cleanFontStack('"Inter Var", system-ui, sans-serif')).toEqual([
      'Inter Var',
      'system-ui',
      'sans-serif',
    ]);
    expect(cleanFontStack(['Evil;}body{color:red', 'Arial'])).toEqual(['Arial']);
    expect(cleanFontStack('</style>')).toBeUndefined();
  });
});
