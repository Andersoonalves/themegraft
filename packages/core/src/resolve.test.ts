import { describe, expect, it } from 'vitest';
import { ThemeGraftError, resolveTheme } from './resolve.js';
import { makeTheme } from './test-fixtures.js';
import type { ResolvedTheme } from './types.js';

const value = (theme: ResolvedTheme, path: string) =>
  theme.tokens.find((t) => t.path === path)?.values;

const palette = {
  color: {
    $type: 'color',
    blue: { 600: { $value: '#2563eb' } },
    primary: { $value: '{color.blue.600}' },
    background: {
      $value: '#ffffff',
      $extensions: { 'dev.themegraft': { mode: { dark: '#000000' } } },
    },
  },
};

const base = makeTheme(
  {
    ...palette,
    radius: { $type: 'dimension', md: { $value: '8px' } },
  },
  { id: 'base' },
);

describe('resolveTheme', () => {
  it('resolves aliases, chained aliases and per-mode values', () => {
    const theme = makeTheme({
      ...palette,
      color: {
        ...palette.color,
        ring: { $value: '{color.primary}' },
        text: {
          $value: '#111111',
          $extensions: { 'dev.themegraft': { mode: { dark: '{color.background}' } } },
        },
      },
    });
    const resolved = resolveTheme(theme);
    expect(value(resolved, 'color.primary')).toEqual({ light: '#2563eb', dark: '#2563eb' });
    expect(value(resolved, 'color.ring')).toEqual({ light: '#2563eb', dark: '#2563eb' });
    // A mode value can be an alias; it resolves in the same mode.
    expect(value(resolved, 'color.text')).toEqual({ light: '#111111', dark: '#000000' });
  });

  it('falls back to the base value for a mode without its own value', () => {
    const resolved = resolveTheme(makeTheme(palette));
    expect(value(resolved, 'color.background')).toEqual({ light: '#ffffff', dark: '#000000' });
    expect(value(resolved, 'color.blue.600')).toEqual({ light: '#2563eb', dark: '#2563eb' });
  });

  it('infers the type of an untyped alias from its target', () => {
    const resolved = resolveTheme(makeTheme({ ...palette, link: { $value: '{color.primary}' } }));
    expect(resolved.tokens.find((t) => t.path === 'link')?.type).toBe('color');
  });

  it('resolves aliases inside shadow layers', () => {
    const resolved = resolveTheme(
      makeTheme({
        ...palette,
        shadow: {
          sm: {
            $type: 'shadow',
            $value: {
              color: '{color.background}',
              offsetX: '0px',
              offsetY: '1px',
              blur: '2px',
              spread: '0px',
            },
          },
        },
      }),
    );
    expect(value(resolved, 'shadow.sm')?.dark).toMatchObject({ color: '#000000' });
  });

  it('throws a ThemeGraftError listing the issues for a cycle', () => {
    const theme = makeTheme({
      color: { $type: 'color', a: { $value: '{color.b}' }, b: { $value: '{color.a}' } },
    });
    expect(() => resolveTheme(theme)).toThrow(ThemeGraftError);
    expect(() => resolveTheme(theme)).toThrow(/CIRCULAR_REFERENCE/);
  });

  it('composes two themes: extends first, then the theme itself (later wins)', () => {
    const accent = makeTheme(
      { color: { $type: 'color', primary: { $value: '#ff0000' } } },
      { id: 'accent' },
    );
    const child = makeTheme(
      { radius: { $type: 'dimension', md: { $value: '2px' } } },
      { id: 'child', extends: ['base', 'accent'] },
    );
    const resolved = resolveTheme(child, { themes: [base, accent] });
    expect(value(resolved, 'color.primary')).toEqual({ light: '#ff0000', dark: '#ff0000' });
    expect(value(resolved, 'radius.md')).toEqual({ light: '2px', dark: '2px' });
    expect(value(resolved, 'color.background')).toEqual({ light: '#ffffff', dark: '#000000' });

    // Order of `extends` decides conflicts: base listed last wins now.
    const flipped = makeTheme({}, { id: 'child', extends: ['accent', 'base'] });
    expect(value(resolveTheme(flipped, { themes: [base, accent] }), 'color.primary')).toEqual({
      light: '#2563eb',
      dark: '#2563eb',
    });
  });

  it('lets the extending theme override a base alias target and keeps aliases late-bound', () => {
    const child = makeTheme(
      { color: { $type: 'color', blue: { 600: { $value: '#1e40af' } } } },
      { id: 'child', extends: ['base'] },
    );
    expect(value(resolveTheme(child, { themes: [base] }), 'color.primary')?.light).toBe('#1e40af');
  });

  it('applies overrides last, and an override flows through aliases', () => {
    const resolved = resolveTheme(base, { overrides: { 'color.blue.600': '#7c3aed' } });
    expect(value(resolved, 'color.primary')).toEqual({ light: '#7c3aed', dark: '#7c3aed' });
  });

  it('applies a per-mode override only to that mode', () => {
    const resolved = resolveTheme(base, { overrides: { 'color.background': { dark: '#101010' } } });
    expect(value(resolved, 'color.background')).toEqual({ light: '#ffffff', dark: '#101010' });
  });

  it('rejects an override of an unknown token or an invalid override value', () => {
    expect(() => resolveTheme(base, { overrides: { 'color.nope': '#fff' } })).toThrow(
      /Override targets "color.nope"/,
    );
    expect(() => resolveTheme(base, { overrides: { 'radius.md': 'big' } })).toThrow(
      /INVALID_VALUE\] radius.md: Invalid dimension/,
    );
  });

  it('reports unknown and circular extends', () => {
    expect(() => resolveTheme(makeTheme({}, { extends: ['ghost'] }))).toThrow(
      /Base theme "ghost" was not found/,
    );
    const a = makeTheme({}, { id: 'a', extends: ['b'] });
    const b = makeTheme({}, { id: 'b', extends: ['a'] });
    expect(() => resolveTheme(a, { themes: [a, b] })).toThrow(/Circular extends: a → b → a/);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(resolveTheme(base))).toBe(JSON.stringify(resolveTheme(base)));
  });

  it('uses light as default mode, or the first declared mode without light', () => {
    expect(resolveTheme(base).defaultMode).toBe('light');
    expect(resolveTheme(makeTheme({}, { modes: ['dark'] })).defaultMode).toBe('dark');
  });
});
