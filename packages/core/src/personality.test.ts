// Optional personality tokens (ADR 0020): defaults for themes that leave them out, type checks
// for themes that set them, and contract 0.1.0 themes still validating and compiling.
import { describe, expect, it } from 'vitest';
import ember010 from './__fixtures__/ember-0.1.0.json' with { type: 'json' };
import { compileCss, cssVarName as cssVarNameOf, cssVariables } from './compile.js';
import { DERIVED_TOKENS, REQUIRED_TOKENS } from './constants.js';
import { resolveTheme } from './resolve.js';
import { OFFICIAL_THEME_IDS, loadOfficialTheme, makeTheme } from './test-fixtures.js';
import { validateTheme } from './validate.js';

const values = (theme: unknown, mode?: 'light' | 'dark') => cssVariables(resolveTheme(theme), mode);

describe('personality tokens', () => {
  it('keeps a 0.1.0 theme valid in strict mode and gives it every personality variable', () => {
    expect(validateTheme(ember010, { strict: true })).toMatchObject({ ok: true, warnings: [] });
    const vars = values(ember010);
    for (const d of DERIVED_TOKENS) expect(Object.keys(vars)).toContain(cssVarNameOf(d.path));
    // Defaults follow the theme's own tokens, mode by mode.
    expect(vars['--tg-input-radius']).toBe(vars['--tg-radius-md']);
    expect(vars['--tg-card-background']).toBe(vars['--tg-color-surface']);
    expect(values(ember010, 'dark')['--tg-card-background']).toBe(
      values(ember010, 'dark')['--tg-color-surface'],
    );
    expect(vars['--tg-button-shadow']).toBe(vars['--tg-shadow-sm']);
    expect(vars['--tg-font-label-transform']).toBe('uppercase');
    // Every 0.1.0 variable keeps its value.
    const css = compileCss(resolveTheme(ember010));
    for (const path of REQUIRED_TOKENS) expect(css).toContain(`${cssVarNameOf(path)}:`);
  });

  it('adds nothing to an incomplete theme', () => {
    const theme = makeTheme({ color: { brand: { $type: 'color', $value: '#3366ff' } } });
    expect(resolveTheme(theme).tokens.map((t) => t.path)).toEqual(['color.brand']);
  });

  it('lets a theme set and override personality tokens', () => {
    const theme = loadOfficialTheme('prism');
    expect(values(theme)['--tg-button-radius']).toBe('9999px');
    const overridden = cssVariables(
      resolveTheme(ember010, { overrides: { 'card.radius': '0px', 'input.paddingX': '20px' } }),
    );
    expect(overridden).toMatchObject({ '--tg-card-radius': '0px', '--tg-input-padding-x': '20px' });
  });

  it('warns about a personality token of the wrong type, and errors with strict', () => {
    const theme = { ...ember010, card: { radius: { $type: 'color', $value: '#ff0000' } } };
    const loose = validateTheme(theme);
    expect(loose.ok).toBe(true);
    expect(loose.warnings).toContainEqual(
      expect.objectContaining({ code: 'INVALID_TYPE', path: 'card.radius' }),
    );
    expect(validateTheme(theme, { strict: true }).ok).toBe(false);
  });

  it('checks text-transform keywords', () => {
    const theme = {
      ...ember010,
      button: { textTransform: { $type: 'string', $value: 'shout' } },
    };
    const result = validateTheme(theme, { strict: true });
    expect(result.ok ? [] : result.errors).toContainEqual(
      expect.objectContaining({ code: 'INVALID_TYPE', path: 'button.textTransform' }),
    );
  });

  it('gives each official theme its own look', () => {
    const looks = OFFICIAL_THEME_IDS.map((id) => {
      const v = values(loadOfficialTheme(id));
      return [
        v['--tg-font-family-heading'],
        v['--tg-input-border-width'],
        v['--tg-input-border-bottom-width'],
        v['--tg-input-background'],
        v['--tg-card-radius'],
        v['--tg-card-shadow'],
        v['--tg-button-radius'],
        v['--tg-control-height'],
      ].join('|');
    });
    expect(new Set(looks).size).toBe(OFFICIAL_THEME_IDS.length);
  });
});
