import { Theme } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { REQUIRED_TOKENS } from '@themegraft/core';
import { describe, expect, it } from 'vitest';
import {
  THEMEGRAFT_DARK_MODE_SELECTOR,
  ThemeGraftPreset,
  themeGraftPalette,
  themeGraftTokens,
} from './index.js';

const required = new Set(
  REQUIRED_TOKENS.map(
    (t) => `--tg-${t.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replaceAll('.', '-')}`,
  ),
);

/** The CSS variables PrimeUIX generates for the preset, as PrimeNG injects them. */
function presetCss(): string {
  Theme.setTheme({
    preset: ThemeGraftPreset,
    options: { darkModeSelector: THEMEGRAFT_DARK_MODE_SELECTOR },
  });
  return JSON.stringify(Theme.getCommon('common', {}));
}

describe('@themegraft/primeng', () => {
  it('generates PrimeNG variables that read the ThemeGraft tokens', () => {
    const css = presetCss();
    expect(css).toContain('--p-primary-color:var(--tg-color-primary);');
    expect(css).toContain('--p-primary-contrast-color:var(--tg-color-primary-foreground);');
    expect(css).toContain('--p-content-background:var(--tg-color-surface);');
    expect(css).toContain('--p-text-color:var(--tg-color-foreground);');
    expect(css).toContain('--p-border-radius-md:var(--tg-radius-md);');
    expect(css).toContain('--p-red-500:var(--tg-color-danger);');
    // PrimeNG's own dark tokens switch with the ThemeGraft mode, not the OS preference.
    expect(css).toContain(':root[data-tg-mode=\\"dark\\"]');
    expect(css).not.toContain('prefers-color-scheme');
  });

  it('keeps every Aura component', () => {
    expect(Object.keys(ThemeGraftPreset.components ?? {})).toEqual(
      expect.arrayContaining(Object.keys(Aura.components ?? {})),
    );
  });

  it('puts colors where the base preset keeps them', () => {
    const perScheme = themeGraftTokens({ semantic: { colorScheme: {} } }).semantic as Record<
      string,
      Record<string, Record<string, unknown>>
    >;
    expect(perScheme['colorScheme']?.['dark']?.['content']).toMatchObject({
      background: 'var(--tg-color-surface)',
    });
    const flat = themeGraftTokens({ semantic: {} }).semantic as Record<
      string,
      Record<string, unknown>
    >;
    expect(flat['colorScheme']).toBeUndefined();
    expect(flat['content']).toMatchObject({
      background: 'var(--tg-color-surface)',
      borderRadius: 'var(--tg-radius-md)',
    });
  });

  it('builds a full 50..950 palette with the color itself at 400 and 500', () => {
    const palette = themeGraftPalette('var(--tg-color-danger)');
    expect(Object.keys(palette)).toHaveLength(11);
    expect(palette['400']).toBe('var(--tg-color-danger)');
    expect(palette['500']).toBe('var(--tg-color-danger)');
    expect(palette['50']).toContain('color-mix(in srgb, var(--tg-color-danger) 8%');
  });

  it('uses only contract tokens, with a fallback for optional ones', () => {
    const text = JSON.stringify(themeGraftTokens());
    for (const [, name, fallback] of text.matchAll(/var\((--tg-[a-z0-9-]+)(,)?/g)) {
      if (!fallback) expect(required).toContain(name);
    }
  });
});
