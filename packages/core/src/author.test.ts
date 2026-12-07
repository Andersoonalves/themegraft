import { describe, expect, it } from 'vitest';
import {
  authorTheme,
  checkContrast,
  createTheme,
  diffThemes,
  patchTheme,
  resolveTheme,
  standaloneTheme,
  validateTheme,
  type ThemeDocument,
} from './index.js';
import { loadOfficialTheme, makeTheme, OFFICIAL_THEME_IDS } from './test-fixtures.js';

const themes = OFFICIAL_THEME_IDS.map(loadOfficialTheme);
const value = (doc: ThemeDocument, path: string, mode: 'light' | 'dark' = 'light') =>
  resolveTheme(doc, { themes }).tokens.find((t) => t.path === path)?.values[mode];

describe('createTheme', () => {
  it('builds on a base theme from a partial token map', () => {
    const doc = createTheme(
      {
        id: 'brand',
        name: 'Brand',
        extends: ['minimal'],
        tokens: {
          'color.primary': { light: '#2563eb', dark: '#60a5fa' },
          'radius.md': '10px',
          'color.brand.accent': '#f97316',
        },
      },
      { themes },
    );
    expect(validateTheme(doc, { themes, strict: true }).ok).toBe(true);
    expect(value(doc, 'color.primary')).toBe('#2563eb');
    expect(value(doc, 'color.primary', 'dark')).toBe('#60a5fa');
    expect(value(doc, 'radius.md')).toBe('10px');
    expect(doc).toMatchObject({ color: { brand: { accent: { $type: 'color' } } } });
  });

  it('keeps the base value in modes a per-mode patch leaves out', () => {
    const doc = createTheme(
      { id: 'x', name: 'X', extends: ['minimal'], tokens: { 'color.border': { dark: '#333333' } } },
      { themes },
    );
    expect(value(doc, 'color.border')).toBe(
      value(loadOfficialTheme('minimal') as ThemeDocument, 'color.border'),
    );
    expect(value(doc, 'color.border', 'dark')).toBe('#333333');
  });

  it('refuses paths that are not token paths or cross a token', () => {
    const base = createTheme({ id: 'x', name: 'X', tokens: { 'color.a': '#000000' } });
    expect(() => patchTheme(base, { '__proto__.polluted': '#000000' })).toThrow(/not a token path/);
    expect(() => patchTheme(base, { 'color.$type': 'x' })).toThrow(/not a token path/);
    expect(() => patchTheme(base, { 'color.a.b': '#000000' })).toThrow(/is a token/);
    expect(() => patchTheme(base, { color: '#000000' })).toThrow(/group of tokens/);
    expect(() => patchTheme(base, { 'color.zzz': null })).toThrow(/not defined in this theme/);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});

describe('patchTheme', () => {
  it('replaces, removes and prunes', () => {
    const doc = patchTheme(makeTheme({ color: { $type: 'color', a: { $value: '#000000' } } }), {
      'color.a': null,
      'space.1': '4px',
    });
    expect(doc).not.toHaveProperty('color');
    expect(doc).toMatchObject({ space: { 1: { $type: 'dimension', $value: '4px' } } });
  });

  it('a plain value replaces every mode', () => {
    const minimal = loadOfficialTheme('minimal');
    const doc = patchTheme(minimal, { 'color.background': '#fafafa' }, { themes });
    expect(value(doc, 'color.background', 'dark')).toBe('#fafafa');
    expect(minimal).toEqual(loadOfficialTheme('minimal'));
  });
});

describe('authorTheme', () => {
  it('repairs failing contrast pairs by moving the foreground', () => {
    const doc = createTheme(
      {
        id: 'low',
        name: 'Low',
        extends: ['minimal'],
        tokens: { 'color.primary': '#9ca3af', 'color.primaryForeground': '#ffffff' },
      },
      { themes },
    );
    const before = checkContrast(resolveTheme(doc, { themes }));
    expect(before.some((c) => !c.pass)).toBe(true);
    const r = authorTheme(doc, { themes });
    expect(r).toMatchObject({ ok: true, complete: true, accessible: true });
    expect(r.fixes.map((f) => f.token)).toContain('color.primaryForeground');
    expect(value(r.theme, 'color.primary')).toBe('#9ca3af');
    expect(r.contrast.every((c) => c.pass && c.ratio! >= c.min)).toBe(true);
  });

  it('reports without fixing when asked, and never throws on an invalid theme', () => {
    const doc = createTheme(
      {
        id: 'low',
        name: 'Low',
        extends: ['minimal'],
        tokens: { 'color.primaryForeground': '#9ca3af' },
      },
      { themes },
    );
    expect(authorTheme(doc, { themes, fixContrast: false })).toMatchObject({
      ok: true,
      accessible: false,
      fixes: [],
    });
    const bad = authorTheme({ nope: 1 });
    expect(bad.ok).toBe(false);
    expect(bad.accessible).toBe(false);
  });

  it('flags missing required tokens as incomplete', () => {
    const r = authorTheme(
      createTheme({ id: 'bare', name: 'Bare', tokens: { 'color.primary': '#2563eb' } }),
    );
    expect(r).toMatchObject({ ok: true, complete: false });
    expect(r.contrast.find((c) => c.foreground === 'color.foreground')?.missing).toMatch(
      /No colour/,
    );
  });
});

describe('standaloneTheme and diffThemes', () => {
  it('flattens a composed theme into one that validates without bases', () => {
    const doc = createTheme(
      { id: 'mix', name: 'Mix', extends: ['minimal', 'ember'], tokens: { 'radius.md': '3px' } },
      { themes },
    );
    const resolved = resolveTheme(doc, { themes });
    const flat = standaloneTheme(resolved);
    expect(flat.$extensions['dev.themegraft'].extends).toBeUndefined();
    expect(validateTheme(flat, { strict: true }).ok).toBe(true);
    const byPath = (t: { path: string }[]) => [...t].sort((x, y) => x.path.localeCompare(y.path));
    expect(byPath(resolveTheme(flat).tokens)).toEqual(byPath(resolved.tokens));
  });

  it('lists added, removed and changed tokens per mode', () => {
    const a = resolveTheme(
      makeTheme({ color: { $type: 'color', a: { $value: '#000000' }, b: { $value: '#111111' } } }),
    );
    const b = resolveTheme(
      makeTheme({
        color: {
          $type: 'color',
          a: { $value: '#000000' },
          c: {
            $value: '#222222',
            $extensions: { 'dev.themegraft': { mode: { dark: '#333333' } } },
          },
        },
      }),
    );
    expect(diffThemes(a, b)).toEqual({
      added: ['color.c'],
      removed: ['color.b'],
      changed: [],
      unchanged: 1,
    });
    const c = resolveTheme(
      makeTheme({
        color: {
          $type: 'color',
          a: {
            $value: '#000000',
            $extensions: { 'dev.themegraft': { mode: { dark: '#ffffff' } } },
          },
        },
      }),
    );
    expect(diffThemes(a, c).changed).toEqual([
      { path: 'color.a', mode: 'dark', from: '#000000', to: '#ffffff' },
    ]);
  });
});
