// @vitest-environment happy-dom
// The complete picker (ADR 0025): i18n, grouped Customize, sidebar colour, brand options, share,
// preview, undo/redo, saved looks and reset all.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemePickerElement, EN_LABELS, PT_BR_LABELS, pickerLabels } from './picker.js';
import { CUSTOM_STYLE_ID, createPersonalizer, pickerController } from './personalize.js';
import { createRuntime } from './runtime.js';
import { createSettings, decodeSettings, encodeSettings } from './settings.js';
import { antiFlashSnippet } from './snippet.js';
import { AXES, AXIS_NAMES } from './axes.js';
import { BRAND_SWATCHES, STYLE_LOOKS, activeLook } from './looks.js';

const picker_checked = (root: Element) =>
  [...root.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);

const THEMES = ['minimal', 'midnight', 'custom'];
const tick = () => new Promise((r) => setTimeout(r, 0));

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

function setup(attrs: Record<string, string> = {}, storage = new MemoryStorage()) {
  const env = { document };
  const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', env, storage });
  const personalizer = createPersonalizer(runtime, { env, storage });
  const settings = createSettings(runtime, personalizer, { env, storage, maxPresets: 2 });
  const picker = document.createElement('tg-theme-picker') as ThemePickerElement;
  for (const [k, v] of Object.entries(attrs)) picker.setAttribute(k, v);
  picker.controller = pickerController(runtime, personalizer, THEMES, settings);
  document.body.append(picker);
  const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
    picker.querySelector(`[data-testid="${id}"]`) as T;
  const change = (id: string, value: string, event = 'change') => {
    const node = $<HTMLInputElement>(id);
    node.value = value;
    node.dispatchEvent(new Event(event));
  };
  return { runtime, personalizer, settings, picker, $, change, storage };
}

afterEach(() => {
  document.body.replaceChildren();
  document.getElementById(CUSTOM_STYLE_ID)?.remove();
  const html = document.documentElement;
  for (const a of [...html.attributes])
    if (a.name.startsWith('data-tg-')) html.removeAttribute(a.name);
  html.removeAttribute('style');
  html.removeAttribute('lang');
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('picker labels', () => {
  it('pt-BR covers every string, axis and value; partial labels merge deeply', () => {
    const keys = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' ? keys(v).map((s) => `${k}.${s}`) : [k],
      );
    expect(keys(PT_BR_LABELS).sort()).toEqual(keys(EN_LABELS).sort());
    for (const axis of AXIS_NAMES) {
      expect(Object.keys(PT_BR_LABELS.axes[axis].values)).toEqual(Object.keys(AXES[axis].values));
    }
    const l = pickerLabels('pt', { theme: 'Visual', axes: { nav: { values: { brand: 'Cor' } } } });
    expect([l.theme, l.appearance, l.axes.nav.values.brand, l.axes.nav.label]).toEqual([
      'Visual',
      'Aparência',
      'Cor',
      'Menu lateral',
    ]);
    expect(pickerLabels('fr').theme).toBe('Theme');
  });

  it('locale and labels (attribute JSON or property) change the text', () => {
    const { picker, $ } = setup({ locale: 'pt-BR', labels: '{"keep":"Usar este"}' });
    expect(picker.getAttribute('aria-label')).toBe('Configurações de tema');
    expect([...picker.querySelectorAll('legend.tgp-label')].map((l) => l.textContent)).toEqual([
      'Tema',
      'Aparência',
      'Cor da marca',
    ]);
    expect($('tgp-keep').textContent).toBe('Usar este');
    expect($('tgp-group-accessibility').querySelector('h4')!.textContent).toBe('Leitura');
    const motion = $('tgp-axis-motion');
    expect([...motion.querySelectorAll('.tgp-tile-name')].map((o) => o.textContent)).toEqual([
      'Completo',
      'Reduzido',
      'Nenhum',
      'Como no dispositivo',
    ]);
    expect($('tgp-switch-contrast').closest('label')!.textContent).toContain('Aumentar contraste');
    expect($('tgp-look-compact').closest('label')!.textContent).toContain('Compacto');
    picker.labels = { theme: 'Look' };
    expect(picker.querySelector('legend')!.textContent).toBe('Look');
    picker.setAttribute('locale', 'en');
    expect(picker.getAttribute('aria-label')).toBe('Theme settings');
  });

  it('an app aria-label wins over the locale', () => {
    const { picker } = setup({ 'aria-label': 'Look', locale: 'pt-BR' });
    expect(picker.getAttribute('aria-label')).toBe('Look');
  });
});

describe('Customize groups', () => {
  it('groups axes from metadata; the axes attribute limits and empty groups go away', () => {
    const { picker } = setup();
    const ids = [...picker.querySelectorAll('[data-testid^="tgp-group-"]')].map(
      (d) => (d as HTMLElement).dataset['testid'],
    );
    expect(ids).toEqual(['tgp-group-accessibility', 'tgp-group-style', 'tgp-group-components']);
    for (const axis of AXIS_NAMES.filter((a) => a !== 'text' && a !== 'vision')) {
      const group = picker.querySelector(`[data-testid="tgp-axis-${axis}"]`)!;
      expect(group.closest(`[data-testid="tgp-group-${AXES[axis].group}"]`)).not.toBeNull();
    }
    document.body.replaceChildren();
    const limited = setup({ axes: 'button nav' }).picker;
    expect(limited.querySelector('[data-testid="tgp-group-accessibility"]')).toBeNull();
    expect(limited.querySelectorAll('fieldset[data-axis]')).toHaveLength(2);
  });

  it('only axes with a system rule say "Like my device"; each axis shows its value and a reset', () => {
    const { $, runtime } = setup();
    const label = (axis: string) =>
      $(`tgp-axis-${axis}-system`)?.closest('label')!.querySelector('.tgp-tile-name')!.textContent;
    expect([label('motion'), label('contrast'), label('font')]).toEqual([
      'Like my device',
      'Like my device',
      'System',
    ]);
    const value = $('tgp-axis-density').querySelector('.tgp-part-value')!;
    expect([value.textContent, $('tgp-axis-density-reset').hidden]).toEqual([
      'Theme default',
      true,
    ]);
    runtime.setAxis('density', 'compact');
    expect([value.textContent, $('tgp-axis-density-reset').hidden]).toEqual(['Compact', false]);
    const count = $('tgp-customize').querySelector<HTMLElement>('summary .tgp-count')!;
    expect([count.textContent, count.hidden]).toEqual(['1', false]);
  });

  it('style looks set several axes in one undo step and clear the other look axes', async () => {
    const { $, runtime, settings } = setup();
    expect($<HTMLInputElement>('tgp-look-theme').checked).toBe(true);
    $('tgp-look-rounded').click();
    await tick();
    expect(runtime.getAxes()).toMatchObject(STYLE_LOOKS.find((l) => l.id === 'rounded')!.axes);
    expect($<HTMLInputElement>('tgp-look-rounded').checked).toBe(true);
    $('tgp-look-classic').click();
    await tick();
    expect(runtime.getAxes().button).toBe('square');
    expect(runtime.getAxes().badge).toBeUndefined(); // set by "rounded", not by "classic"
    settings.undo();
    await tick();
    expect(activeLook(runtime.getAxes())?.id).toBe('rounded');
    // A hand-picked axis outside every look matches no look card.
    runtime.setAxis('density', 'spacious');
    expect(picker_checked($('tgp-style'))).toEqual([]);
    $('tgp-reset-style').click();
    expect(activeLook(runtime.getAxes())?.id).toBe('theme');
    // Each look card is drawn with its own axes on a theme scope.
    const mock = $('tgp-look-compact').closest('label')!.querySelector('.tgp-mock')!;
    expect(mock.getAttribute('data-tg-density')).toBe('compact');
    expect(mock.getAttribute('data-tg-button')).toBe(''); // masks the page's own choice
    expect(mock.getAttribute('data-tg-theme')).toBe('minimal');
  });

  it('reading: text size slider, switches that follow the device, colour-blind tiles', () => {
    const { $, runtime } = setup();
    const slider = $<HTMLInputElement>('tgp-text-size');
    expect([slider.value, slider.getAttribute('aria-valuetext')]).toEqual(['1', 'Medium']);
    slider.value = '3';
    slider.dispatchEvent(new Event('input'));
    expect(runtime.getAxes().text).toBeUndefined(); // live preview only while dragging
    slider.dispatchEvent(new Event('change'));
    expect(runtime.getAxes().text).toBe('xl');
    slider.value = '1';
    slider.dispatchEvent(new Event('change'));
    expect(runtime.getAxes().text).toBeUndefined(); // medium is the theme's own size

    const contrast = $<HTMLInputElement>('tgp-switch-contrast');
    expect(contrast.getAttribute('role')).toBe('switch');
    contrast.click();
    expect(runtime.getAxes().contrast).toBe('more');
    runtime.setAxis('contrast', 'system');
    expect(contrast.checked).toBe(true);
    expect(contrast.closest('label')!.textContent).toContain('following your device');
    contrast.click();
    expect(runtime.getAxes().contrast).toBeUndefined();
    $('tgp-switch-font').click();
    expect(runtime.getAxes().font).toBe('legible');

    const tile = $('tgp-reading').querySelector<HTMLInputElement>(
      '[data-testid="tgp-axis-vision-tritan"]',
    )!;
    tile.click();
    expect(runtime.getAxes().vision).toBe('tritan');
    const count = $('tgp-reading').querySelector<HTMLElement>('.tgp-head .tgp-count')!;
    expect(count.textContent).toBe('2');
    $('tgp-reset-reading').click();
    expect(runtime.getAxes()).toEqual({});
  });

  it('brand swatches pick the colour in one tap; the axes stylesheet is there for the tiles', () => {
    const { $, runtime, personalizer } = setup();
    $('tgp-swatch-teal').click();
    expect([runtime.getTheme(), personalizer.getColor()]).toEqual([
      'custom',
      BRAND_SWATCHES['teal'],
    ]);
    expect($<HTMLInputElement>('tgp-swatch-teal').checked).toBe(true);
    expect($<HTMLInputElement>('tgp-swatch-teal').getAttribute('aria-label')).toBe('Teal');
    expect(document.getElementById('tg-axes')?.textContent).toContain('data-tg-density');
  });

  it('nav: custom reveals the sidebar colour, which sets the colour', () => {
    const { $, change, personalizer } = setup();
    const field = $('tgp-nav-hex').closest('.tgp-field') as HTMLElement;
    expect(field.hidden).toBe(true);
    $('tgp-axis-nav-custom').click();
    expect(field.hidden).toBe(false);
    change('tgp-nav-hex', '#0f172a');
    expect(personalizer.getNavColor()).toBe('#0f172a');
    expect(document.documentElement.style.getPropertyValue('--tg-nav-custom-background')).toBe(
      '#0f172a',
    );
    change('tgp-nav-hex', 'nope');
    expect($('tgp-nav-hex').getAttribute('aria-invalid')).toBe('true');
    expect(personalizer.getNavColor()).toBe('#0f172a');
  });
});

describe('brand colour options', () => {
  it('each control updates the options, regenerates the theme and stores them', () => {
    const { $, change, personalizer, runtime, storage } = setup();
    change('tgp-hex', '#0ea5e9');
    const css = document.getElementById(CUSTOM_STYLE_ID)!.textContent;
    change('tgp-variant', 'vibrant');
    change('tgp-contrast', 'high');
    change('tgp-saturation', '0.5');
    change('tgp-neutral', '#a8a29e');
    expect(personalizer.getColorOptions()).toEqual({
      variant: 'vibrant',
      contrast: 'high',
      saturation: 0.5,
      neutral: '#a8a29e',
    });
    expect(document.getElementById(CUSTOM_STYLE_ID)!.textContent).not.toBe(css);
    expect(JSON.parse(storage.data.get('tg:brand')!).options.variant).toBe('vibrant');
    expect($('tgp-saturation').getAttribute('aria-valuetext')).toBe('50%');
    $('tgp-neutral-clear').click();
    expect(personalizer.getColorOptions().neutral).toBeUndefined();
    expect(runtime.getTheme()).toBe('custom');

    // Restored on the next page.
    const next = createPersonalizer(
      createRuntime({ themes: THEMES, defaultTheme: 'custom', env: {}, storage }),
      { env: {}, storage },
    );
    expect(next.getColorOptions()).toEqual({
      variant: 'vibrant',
      contrast: 'high',
      saturation: 0.5,
    });
  });

  it('setColorOptions rejects bad options and changes nothing', () => {
    const { personalizer } = setup();
    expect(() => personalizer.setColorOptions({ variant: 'loud' as never })).toThrow(/Invalid/);
    expect(() => personalizer.setColorOptions({ saturation: 3 })).toThrow(/Invalid/);
    expect(personalizer.getColorOptions()).toEqual({});
  });
});

describe('share, preview, undo and looks', () => {
  it('copy code and copy link use the clipboard; a failure leaves the code selected', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { $, settings } = setup({ 'url-param': 'look' });
    $('tgp-copy-code').click();
    await tick();
    expect(writeText).toHaveBeenLastCalledWith(settings.exportSettings());
    expect($('tgp-status').textContent).toBe('Code copied.');
    $('tgp-copy-link').click();
    await tick();
    expect(new URL(writeText.mock.lastCall![0]).searchParams.get('look')).toBe(
      settings.exportSettings(),
    );
    writeText.mockRejectedValueOnce(new Error('denied'));
    $('tgp-copy-code').click();
    await tick();
    expect($<HTMLInputElement>('tgp-paste').value).toBe(settings.exportSettings());
    expect($('tgp-status').textContent).toMatch(/Could not copy/);
  });

  it('a bad pasted code shows a friendly error; a good one previews with keep/discard', async () => {
    const { $, runtime, settings, storage } = setup();
    const paste = $<HTMLInputElement>('tgp-paste');
    const form = paste.closest('form')!;
    paste.value = 'hello';
    form.requestSubmit();
    expect(paste.getAttribute('aria-invalid')).toBe('true');
    expect($('tgp-paste-error').hidden).toBe(false);
    expect(paste.getAttribute('aria-describedby')).toBe($('tgp-paste-error').id);

    paste.value = encodeSettings({ theme: 'midnight', mode: 'dark' });
    form.requestSubmit();
    await tick();
    expect($('tgp-paste-error').hidden).toBe(true);
    expect(runtime.getTheme()).toBe('midnight');
    expect($('tgp-preview').hidden).toBe(false);
    expect(storage.data.get('tg:theme')).not.toBe('midnight');

    $('tgp-discard').click();
    await tick();
    expect([runtime.getTheme(), settings.isPreviewing(), $('tgp-preview').hidden]).toEqual([
      'minimal',
      false,
      true,
    ]);

    paste.value = encodeSettings({ theme: 'midnight' });
    form.requestSubmit();
    await tick();
    $('tgp-keep').click();
    await tick();
    expect([storage.data.get('tg:theme'), $('tgp-preview').hidden]).toEqual(['midnight', true]);
    expect($('tgp-status').textContent).toBe('Look kept.');
  });

  it('undo/redo buttons follow the history', async () => {
    const { $, runtime } = setup();
    const undo = $<HTMLButtonElement>('tgp-undo');
    const redo = $<HTMLButtonElement>('tgp-redo');
    expect([undo.disabled, redo.disabled]).toEqual([true, true]);
    $<HTMLInputElement>('tgp-theme-midnight').click();
    await tick();
    expect(undo.disabled).toBe(false);
    undo.click();
    await tick();
    expect([runtime.getTheme(), undo.disabled, redo.disabled]).toEqual(['minimal', true, false]);
    redo.click();
    await tick();
    expect(runtime.getTheme()).toBe('midnight');
  });

  it('saves, applies and deletes looks; warns when full or unnamed', async () => {
    const { $, picker, runtime } = setup();
    const name = $<HTMLInputElement>('tgp-look-name');
    const save = name.closest('form')!;
    expect($('tgp-look-list').textContent).toBe('No saved looks yet.');
    save.requestSubmit();
    expect($('tgp-status').textContent).toBe('');
    await tick();
    expect($('tgp-status').textContent).toMatch(/Give the look a name/);
    expect(name.getAttribute('aria-invalid')).toBe('true');

    runtime.setTheme('midnight');
    name.value = 'Night';
    save.requestSubmit();
    runtime.setTheme('minimal');
    name.value = 'Day';
    save.requestSubmit();
    await tick();
    expect([...picker.querySelectorAll('.tgp-looks li > span')].map((s) => s.textContent)).toEqual([
      'Night',
      'Day',
    ]);
    name.value = 'Third';
    save.requestSubmit();
    await tick();
    expect($('tgp-status').textContent).toMatch(/No room/);

    picker.querySelector<HTMLButtonElement>('[data-look="Night"]')!.click();
    await tick();
    expect(runtime.getTheme()).toBe('midnight');
    expect($('tgp-status').textContent).toBe('Applied “Night”.');
    const del = picker.querySelector<HTMLButtonElement>('[data-look-delete="Night"]')!;
    expect(del.getAttribute('aria-label')).toBe('Delete Night');
    del.click();
    await tick();
    expect(picker.querySelectorAll('.tgp-looks li')).toHaveLength(1);
  });

  it('reset all goes back to the defaults in one undo step', async () => {
    const { $, runtime, personalizer, settings } = setup();
    runtime.setState({ theme: 'midnight', mode: 'dark', axes: { density: 'compact' } });
    personalizer.setNavColor('#0f172a');
    personalizer.setColorOptions({ variant: 'mono' });
    await tick();
    $('tgp-reset-all').click();
    await tick();
    expect(settings.snapshot()).toMatchObject({
      theme: 'minimal',
      mode: 'system',
      axes: {},
      navColor: null,
      brandOptions: {},
    });
    expect($('tgp-status').textContent).toBe('Everything is back to the defaults.');
    settings.undo();
    expect(runtime.getTheme()).toBe('midnight');
  });

  it('a picker running on its own loads settings lazily and previews a ?tg= link', async () => {
    history.replaceState(null, '', `/?tg=${encodeSettings({ theme: 'midnight' })}`);
    const picker = document.createElement('tg-theme-picker') as ThemePickerElement;
    picker.setAttribute('themes', 'minimal midnight');
    document.body.append(picker);
    expect(picker.querySelector('[data-testid="tgp-preview"]')).toBeNull();
    await vi.waitFor(() =>
      expect(picker.querySelector('[data-testid="tgp-preview"]')).not.toBeNull(),
    );
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('midnight');
    expect(picker.querySelector<HTMLElement>('[data-testid="tgp-preview"]')!.hidden).toBe(false);
    picker.querySelector<HTMLButtonElement>('[data-testid="tgp-keep"]')!.click();
    expect(location.search).toBe('');
    expect(localStorage.getItem('tg:theme')).toBe('midnight');
  });
});

describe('settings and snippet carry the new options', () => {
  it('codes round-trip brand options and drop bad ones', () => {
    const code = encodeSettings({ brandOptions: { variant: 'mono', saturation: 1.5 } });
    expect(decodeSettings(code, { themes: THEMES })?.brandOptions).toEqual({
      variant: 'mono',
      saturation: 1.5,
    });
    const bad = encodeSettings({ brandOptions: { variant: 'x', saturation: 9 } as never });
    expect(decodeSettings(bad, { themes: THEMES })?.brandOptions).toEqual({});
  });

  it('the anti-flash snippet paints the stored sidebar colour, hex values only', () => {
    localStorage.setItem(
      'tg:nav',
      JSON.stringify({
        color: '#0f172a',
        vars: {
          '--tg-nav-custom-background': '#0f172a',
          '--tg-nav-custom-foreground': 'red;x:url(evil)',
          '--tg-other': '#fff',
        },
      }),
    );
    new Function(antiFlashSnippet({ defaultTheme: 'minimal', navColor: true }))();
    const style = document.documentElement.style;
    expect(style.getPropertyValue('--tg-nav-custom-background')).toBe('#0f172a');
    expect(style.getPropertyValue('--tg-nav-custom-foreground')).toBe('');
    expect(style.getPropertyValue('--tg-other')).toBe('');
  });
});
