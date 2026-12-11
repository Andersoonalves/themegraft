// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { themeCssFromColor } from './brand.js';
import { compileCss } from './compile.js';
import { resolveTheme } from './resolve.js';
import { createRuntime, themeStyleId } from './runtime.js';
import { checkThemeCss } from './theme-css.js';
import { OFFICIAL_THEMES } from './themes.js';

const acme = compileCss(
  resolveTheme({
    ...OFFICIAL_THEMES.minimal!,
    $extensions: {
      'dev.themegraft': { ...OFFICIAL_THEMES.minimal!.$extensions['dev.themegraft'], id: 'acme' },
    },
  }),
);

describe('checkThemeCss', () => {
  it.each(Object.keys(OFFICIAL_THEMES))('accepts the compiled official theme %s', (id) => {
    const resolved = resolveTheme(OFFICIAL_THEMES[id]!);
    expect(checkThemeCss(compileCss(resolved))).toBe(id);
    expect(checkThemeCss(compileCss(resolved, { minify: true }))).toBe(id);
  });

  it('accepts a theme generated from a colour', () => {
    expect(checkThemeCss(themeCssFromColor('#e11d48', { id: 'brand-x' }))).toBe('brand-x');
  });

  it.each([
    ['an @import', `@import url(https://evil.example/x.css);${acme}`],
    [
      'url()',
      acme.replace(
        'color-scheme: light;',
        'color-scheme: light;\n  --tg-x: url(https://evil.example/?leak);',
      ),
    ],
    [
      'image-set()',
      acme.replace('color-scheme: light;', 'color-scheme: light; --tg-x: image-set("x.png" 1x);'),
    ],
    ['an escape', acme.replace('color-scheme: light;', 'color-scheme: light; --tg-x: \\75rl(x);')],
    ['another selector', `${acme}\nbody { --tg-x: red; }`],
    [
      'a non-theme property',
      acme.replace('color-scheme: light;', 'color-scheme: light; background: red;'),
    ],
    ['two themes', acme + acme.replaceAll('"acme"', '"other"')],
    [
      'a closing tag',
      acme.replace('color-scheme: light;', 'color-scheme: light; --tg-x: </style><script>;'),
    ],
    [
      'an attribute selector trick',
      acme.replace('[data-tg-theme="acme"]', '[data-tg-theme="acme"] input[value^="a"]'),
    ],
    ['a comment', acme + '/* hi */'],
    ['nothing', ''],
  ])('refuses %s', (_, css) => {
    expect(() => checkThemeCss(css)).toThrow(/Not a compiled ThemeGraft theme/);
  });
});

describe('runtime.registerTheme / loadThemeCss', () => {
  afterEach(() => {
    document.getElementById(themeStyleId('acme'))?.remove();
    vi.unstubAllGlobals();
  });

  it('adds a tenant theme the runtime then accepts', () => {
    const runtime = createRuntime({
      themes: ['minimal'],
      defaultTheme: 'minimal',
      env: { document },
    });
    expect(runtime.hasTheme('acme')).toBe(false);
    runtime.registerTheme('acme', acme);
    expect(document.getElementById('tg-theme-acme')!.textContent).toBe(acme);
    runtime.setTheme('acme');
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('acme');
    expect(() => runtime.registerTheme('other', acme)).toThrow(/not "other"/);
    expect(() => runtime.registerTheme('x', 'body{}')).toThrow(/Not a compiled/);
  });

  it('fetches, checks and registers CSS', async () => {
    vi.stubGlobal('fetch', async () => new Response(acme));
    const runtime = createRuntime({
      themes: ['minimal'],
      defaultTheme: 'minimal',
      env: { document },
    });
    await expect(runtime.loadThemeCss('/themes/acme.css')).resolves.toBe('acme');
    expect(runtime.hasTheme('acme')).toBe(true);

    vi.stubGlobal('fetch', async () => new Response('@import "x";'));
    await expect(runtime.loadThemeCss('/evil.css')).rejects.toThrow(/Not a compiled/);
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    await expect(runtime.loadThemeCss('/missing.css')).rejects.toThrow(/404/);
  });
});
