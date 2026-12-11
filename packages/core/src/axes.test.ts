// @vitest-environment happy-dom
// Customization axes (ADR 0021): presets, stylesheet specificity, runtime persistence, the
// anti-flash snippet and the picker's "Customize" section.
import { afterEach, describe, expect, it, vi } from 'vitest';
import ember010 from './__fixtures__/ember-0.1.0.json' with { type: 'json' };
import { AXES, AXIS_NAMES, axesCss, axisValueCss, isAxisValue, sanitizeAxes } from './axes.js';
import { cssVarName, cssVariables } from './compile.js';
import { DERIVED_TOKENS, REQUIRED_TOKENS } from './constants.js';
import { DERIVED_COLORS } from './derived-colors.js';
import { createPersonalizer, pickerController } from './personalize.js';
import { ThemePickerElement } from './picker.js';
import { resolveTheme } from './resolve.js';
import { AXES_STYLE_ID, createRuntime, type StorageLike } from './runtime.js';
import { antiFlashSnippet } from './snippet.js';

const KNOWN = new Set<string>([
  ...REQUIRED_TOKENS,
  ...DERIVED_TOKENS.map((d) => d.path),
  ...DERIVED_COLORS.map((d) => d.path),
  'radius.full',
  // Optional status roles of the contract (§2a) that the `vision` axis swaps.
  'color.success',
  'color.successForeground',
  'color.warning',
  'color.warningForeground',
]);
const presets = () =>
  AXIS_NAMES.flatMap((axis) =>
    Object.entries(AXES[axis].presets as Record<string, Record<string, string>>).map(
      ([value, tokens]) => ({ axis, value, tokens }),
    ),
  );

function storage(
  initial: Record<string, string> = {},
): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}
const html = () => document.documentElement;
const clearHtml = () => {
  for (const a of [...html().attributes]) html().removeAttribute(a.name);
  document.getElementById(AXES_STYLE_ID)?.remove();
};

describe('axis presets', () => {
  it('only set contract tokens, never the variable they read, and list a label per value', () => {
    for (const { axis, value, tokens } of presets()) {
      expect(Object.keys(AXES[axis].values)).toContain(value);
      for (const [path, css] of Object.entries(tokens)) {
        expect(KNOWN, `${axis}.${value} sets ${path}`).toContain(path);
        // A custom property that references itself is invalid at computed-value time.
        expect(axisValueCss(css)).not.toContain(`${cssVarName(path)})`);
        expect(axisValueCss(css)).not.toContain(`${cssVarName(path)},`);
      }
    }
    for (const axis of AXIS_NAMES) {
      expect(Object.keys(AXES[axis].values)).toEqual(Object.keys(AXES[axis].presets));
    }
  });

  it('reference only variables a complete theme compiles to', () => {
    const vars = Object.keys(cssVariables(resolveTheme(ember010)));
    for (const { tokens } of presets()) {
      for (const css of Object.values(tokens)) {
        for (const [, name] of axisValueCss(css).matchAll(/var\((--tg-[a-z0-9-]+)/g)) {
          // `nav: custom` reads runtime variables set by `setNavColor`, with theme fallbacks.
          if (name!.startsWith('--tg-nav-custom-')) continue;
          expect(vars).toContain(name);
        }
      }
    }
  });

  it('validates and sanitizes selections', () => {
    expect(isAxisValue('density', 'compact')).toBe(true);
    expect(isAxisValue('density', 'pill')).toBe(false);
    expect(isAxisValue('density', 'constructor')).toBe(false);
    expect(sanitizeAxes({ density: 'compact', button: 'nope', evil: 'x', nav: 'inverse' })).toEqual(
      { density: 'compact', nav: 'inverse' },
    );
    expect(sanitizeAxes('x')).toEqual({});
  });
});

describe('axesCss', () => {
  const css = axesCss();
  // Attribute selectors in a compound: what the specificity of these selectors comes down to.
  const weight = (selector: string) => (selector.match(/\[/g) ?? []).length;

  it('outweighs a compiled theme in any mode, on the element and in nested scopes', () => {
    const selectors = [...css.matchAll(/^(\[[^{}\n]+)\{$/gm)].map((m) => m[1]!.trim());
    // Empty presets (`vision: default`, `standard`, `system`) keep the theme and emit no rule.
    expect(selectors.length).toBe(presets().filter((p) => Object.keys(p.tokens).length).length);
    const themeDark = '[data-tg-theme="x"][data-tg-mode="dark"]';
    for (const list of selectors) {
      const [self, nested] = list.split(/,\s*/);
      expect(weight(self!)).toBe(3);
      expect(weight(nested!)).toBe(3);
      expect(weight(self!)).toBeGreaterThan(weight(themeDark));
      expect(nested).toMatch(/ \[data-tg-theme\]:not\(\[data-tg-[a-z]+\]\)$/);
    }
  });

  it('keeps part axes after global ones, and marks itself as loaded', () => {
    expect(css.indexOf('[data-tg-radius=')).toBeLessThan(css.indexOf('[data-tg-button='));
    expect(css).toContain(':root{--tg-axes:1}');
    expect(axesCss({ minify: true })).not.toContain('\n');
  });
});

describe('accessibility axes (ADR 0022)', () => {
  const css = axesCss();

  it('follow the system setting without JavaScript', () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\n {2}\[data-tg-motion="system"\][^{]+\{\n {4}--tg-motion-scale: 0;/,
    );
    expect(css).toMatch(
      /@media \(prefers-contrast: more\) \{\n {2}\[data-tg-contrast="system"\][^{]+\{\n {4}--tg-color-muted-foreground:/,
    );
    expect(AXES.contrast.presets.standard).toEqual({});
  });

  it('drop glass for reduced transparency and forced colours, and keep focus visible', () => {
    const block = (query: string) => css.slice(css.indexOf(`@media ${query}`));
    expect(block('(prefers-reduced-transparency: reduce)')).toContain('--tg-card-blur: 0px;');
    expect(block('(prefers-reduced-transparency: reduce)')).toContain(
      '[data-tg-card="glass"][data-tg-card="glass"][data-tg-card="glass"][data-tg-card="glass"]',
    );
    expect(block('(forced-colors: active)')).toContain('--tg-color-focus-ring: Highlight;');
  });

  it('scale text and motion through the compiled sizes and durations', () => {
    const vars = cssVariables(resolveTheme(ember010));
    expect(vars['--tg-font-size-md']).toMatch(/^calc\(.+ \* var\(--tg-font-scale, 1\)\)$/);
    expect(vars['--tg-motion-duration-fast']).toMatch(
      /^calc\(.+ \* var\(--tg-motion-scale, 1\)\)$/,
    );
    expect(vars['--tg-font-scale']).toBe('1');
    expect(AXES.text.presets.xl).toEqual({ 'font.scale': '1.25' });
  });
});

describe('runtime axes', () => {
  afterEach(clearHtml);

  it('applies, persists and restores axes, and injects the stylesheet once', () => {
    const store = storage();
    const env = { document, storage: store };
    const runtime = createRuntime({ env, defaultTheme: 'minimal', themes: ['minimal'] });
    expect(runtime.getAxes()).toEqual({});
    expect(document.getElementById(AXES_STYLE_ID)).toBeNull();
    const seen = vi.fn();
    runtime.subscribe(seen);

    runtime.setAxis('density', 'compact');
    runtime.setAxis('button', 'pill');
    expect(html().getAttribute('data-tg-density')).toBe('compact');
    expect(html().getAttribute('data-tg-button')).toBe('pill');
    expect(html().getAttribute('data-tg-theme')).toBe('minimal');
    expect(seen).toHaveBeenLastCalledWith(
      expect.objectContaining({ axes: { density: 'compact', button: 'pill' } }),
    );
    expect(document.querySelectorAll(`#${AXES_STYLE_ID}`)).toHaveLength(1);
    expect(JSON.parse(store.data.get('tg:axes')!)).toEqual({ density: 'compact', button: 'pill' });

    runtime.setAxis('button', null);
    expect(html().hasAttribute('data-tg-button')).toBe(false);
    runtime.destroy();

    const again = createRuntime({ env, defaultTheme: 'minimal', themes: ['minimal'] });
    expect(again.getAxes()).toEqual({ density: 'compact' });
    expect(html().getAttribute('data-tg-density')).toBe('compact');
    expect(() => again.setAxis('density', 'huge' as never)).toThrow(/Unknown density preset/);
    expect(() => again.setAxes({ shape: 'x' } as never)).toThrow(/Unknown axis/);
    again.resetAxes();
    expect(again.getAxes()).toEqual({});
    expect(html().hasAttribute('data-tg-density')).toBe(false);
  });

  it('starts from app defaults, lets the user go back to the theme, ignores bad stored data', () => {
    const store = storage({ 'tg:axes': '{"nav":"inverse","card":"nope","evil":"x"}' });
    const runtime = createRuntime({
      env: { document, storage: store },
      defaultTheme: 'minimal',
      defaultAxes: { density: 'compact', card: 'flat' },
      injectAxesCss: false,
    });
    expect(runtime.getAxes()).toEqual({ density: 'compact', card: 'flat', nav: 'inverse' });
    runtime.setAxis('density', null);
    expect(runtime.getAxes()).toEqual({ card: 'flat', nav: 'inverse' });
    expect(JSON.parse(store.data.get('tg:axes')!)).toMatchObject({ density: null });
    expect(document.getElementById(AXES_STYLE_ID)).toBeNull();
    runtime.resetAxes();
    expect(runtime.getAxes()).toEqual({ density: 'compact', card: 'flat' });

    const broken = createRuntime({
      env: { document, storage: storage({ 'tg:axes': 'not json' }) },
      defaultTheme: 'minimal',
    });
    expect(broken.getAxes()).toEqual({});
  });

  it('keeps axes in memory on a server', () => {
    const runtime = createRuntime({ env: {}, defaultTheme: 'minimal' });
    runtime.setAxis('table', 'striped');
    expect(runtime.getAxes()).toEqual({ table: 'striped' });
  });
});

describe('anti-flash snippet axes', () => {
  afterEach(() => {
    localStorage.clear();
    clearHtml();
  });
  const run = (code: string) => new Function(code)();

  it('sets stored and default axes before paint, and only known presets', () => {
    localStorage.setItem(
      'tg:axes',
      JSON.stringify({ density: 'compact', button: 'x" onload="alert(1)', nav: null }),
    );
    run(
      antiFlashSnippet({
        defaultTheme: 'minimal',
        defaultMode: 'light',
        axes: true,
        defaultAxes: { nav: 'brand', card: 'glass' },
      }),
    );
    expect(html().getAttribute('data-tg-density')).toBe('compact');
    expect(html().hasAttribute('data-tg-button')).toBe(false);
    expect(html().hasAttribute('data-tg-nav')).toBe(false);
    expect(html().getAttribute('data-tg-card')).toBe('glass');
  });

  it('survives junk in storage and is unchanged without the option', () => {
    localStorage.setItem('tg:axes', '7');
    run(antiFlashSnippet({ defaultTheme: 'minimal', axes: true }));
    expect(html().getAttribute('data-tg-theme')).toBe('minimal');
    expect(antiFlashSnippet({ defaultTheme: 'minimal' })).not.toContain('tg:axes');
  });
});

describe('<tg-theme-picker> Customize', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    clearHtml();
  });

  const mount = (attrs: Record<string, string> = {}) => {
    const runtime = createRuntime({
      env: { document },
      defaultTheme: 'minimal',
      themes: ['minimal'],
    });
    const personalizer = createPersonalizer(runtime, { env: { document }, storage: null });
    const picker = document.createElement('tg-theme-picker') as ThemePickerElement;
    for (const [k, v] of Object.entries(attrs)) picker.setAttribute(k, v);
    picker.controller = pickerController(runtime, personalizer, ['minimal']);
    document.body.append(picker);
    return { runtime, picker };
  };

  it('offers one labelled radio group per axis, with a tile per value, and drives the runtime', () => {
    const { runtime, picker } = mount();
    const groups = [...picker.querySelectorAll<HTMLFieldSetElement>('fieldset[data-axis]')];
    // Grouped (ADR 0025), every axis once; no "theme" tile: leaving an axis alone is the theme.
    // Text size (slider) and colour vision (tiles) live only in "Reading and accessibility".
    expect(groups.map((g) => g.dataset['axis']).sort()).toEqual(
      AXIS_NAMES.filter((a) => a !== 'text' && a !== 'vision').sort(),
    );
    expect(groups[0]!.dataset['axis']).toBe('spacing');
    expect(picker.querySelector('[data-testid="tgp-text-size"]')).not.toBeNull();
    expect(picker.querySelector('[data-testid="tgp-axis-vision-tritan"]')).not.toBeNull();
    for (const g of groups) {
      const axis = g.dataset['axis'] as keyof typeof AXES;
      expect(g.querySelectorAll('input[type=radio]')).toHaveLength(
        Object.keys(AXES[axis].values).length,
      );
    }
    const density = picker.querySelector('[data-testid="tgp-axis-density"]')!;
    expect(density.querySelector('legend')?.textContent).toBe('Density');
    const spacious = q(picker, 'tgp-axis-density-spacious');
    expect(spacious.checked).toBe(false);
    spacious.click();
    expect(runtime.getAxes()).toEqual({ density: 'spacious' });
    // Each tile draws its preset: the preview carries the axis attribute.
    expect(spacious.parentElement!.querySelector('[data-tg-density="spacious"]')).not.toBeNull();
    runtime.setAxis('nav', 'tinted');
    expect(q(picker, 'tgp-axis-nav-tinted').checked).toBe(true);
    q(picker, 'tgp-axis-nav-reset').click();
    expect(runtime.getAxes()).toEqual({ density: 'spacious' });
    q(picker, 'tgp-axes-reset').click();
    expect(runtime.getAxes()).toEqual({});
  });

  it('limits or hides the section with the axes attribute', () => {
    const { picker } = mount({ axes: 'button nav' });
    expect(picker.querySelectorAll('fieldset[data-axis]')).toHaveLength(2);
    expect(picker.querySelector('[data-testid="tgp-reading"]')).toBeNull();
    expect(picker.querySelector('[data-testid="tgp-style"]')).toBeNull();
    document.body.replaceChildren();
    const hidden = mount({ axes: 'none' }).picker;
    expect(hidden.querySelector('[data-testid="tgp-customize"]')).toBeNull();
  });
});

const q = (root: Element, id: string) =>
  root.querySelector(`[data-testid="${id}"]`) as HTMLInputElement;

describe('colour vision and custom sidebar colour (ADR 0024)', () => {
  afterEach(clearHtml);

  it('vision presets swap status roles and chart order; default adds no rule', () => {
    const css = axesCss();
    expect(css).toContain('--tg-color-success: var(--tg-color-protan-deutan-success);');
    expect(css).toContain('--tg-color-danger-subtle: var(--tg-color-tritan-danger-subtle);');
    expect(css).toContain('--tg-color-chart-1: var(--tg-color-tritan-chart-1);');
    expect(css).not.toContain('[data-tg-vision="default"]');
    expect(isAxisValue('vision', 'protan-deutan')).toBe(true);
  });

  it('setNavColor paints the sidebar variables, selects nav: custom, stores and restores', () => {
    const store = storage();
    const env = { document, storage: store };
    const runtime = createRuntime({ env, defaultTheme: 'minimal', themes: ['minimal'] });
    const personalizer = createPersonalizer(runtime, { env });
    const seen = vi.fn();
    personalizer.subscribe(seen);
    personalizer.setNavColor('#0F172A');
    expect(personalizer.getNavColor()).toBe('#0f172a');
    expect(html().getAttribute('data-tg-nav')).toBe('custom');
    expect(html().style.getPropertyValue('--tg-nav-custom-background')).toBe('#0f172a');
    expect(html().style.getPropertyValue('--tg-nav-custom-active-foreground')).not.toBe('');
    const stored = JSON.parse(store.data.get('tg:nav')!);
    expect(stored.color).toBe('#0f172a');
    expect(stored.vars['--tg-nav-custom-background']).toBe('#0f172a');
    expect(seen).toHaveBeenCalled();
    runtime.destroy();
    clearHtml();

    const again = createRuntime({ env, defaultTheme: 'minimal', themes: ['minimal'] });
    const restored = createPersonalizer(again, { env });
    expect(restored.getNavColor()).toBe('#0f172a');
    expect(html().getAttribute('data-tg-nav')).toBe('custom');
    expect(html().style.getPropertyValue('--tg-nav-custom-background')).toBe('#0f172a');
    expect(() => restored.setNavColor('navy')).toThrow(/not a colour/);
    restored.setNavColor(null);
    expect(restored.getNavColor()).toBeNull();
    expect(html().hasAttribute('data-tg-nav')).toBe(false);
    expect(html().style.getPropertyValue('--tg-nav-custom-background')).toBe('');
  });
});
