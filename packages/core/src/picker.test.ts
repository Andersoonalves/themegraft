// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { ThemePickerElement } from './picker.js';
import { CUSTOM_STYLE_ID, createPersonalizer, pickerController } from './personalize.js';
import { createRuntime } from './runtime.js';

const THEMES = ['minimal', 'midnight', 'custom'];

function mount(attrs: Record<string, string> = {}) {
  const picker = document.createElement('tg-theme-picker') as ThemePickerElement;
  for (const [k, v] of Object.entries(attrs)) picker.setAttribute(k, v);
  return picker;
}
const q = <T extends Element>(root: Element, selector: string) => root.querySelector(selector) as T;

describe('<tg-theme-picker>', () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.getElementById(CUSTOM_STYLE_ID)?.remove();
    localStorage.clear();
  });

  it('is defined and waits for a controller', () => {
    const picker = mount();
    expect(picker).toBeInstanceOf(ThemePickerElement);
    document.body.append(picker);
    expect(picker.childElementCount).toBe(0);
  });

  it('renders labelled radio groups and drives the controller', () => {
    const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', env: { document } });
    const personalizer = createPersonalizer(runtime, { env: { document }, storage: null });
    const picker = mount();
    picker.controller = pickerController(runtime, personalizer, THEMES);
    document.body.append(picker);

    const legends = [...picker.querySelectorAll('legend')].map((l) => l.textContent);
    expect(legends.slice(0, 3)).toEqual(['Theme', 'Appearance', 'Brand colour']);
    const midnight = q<HTMLInputElement>(picker, '[data-testid="tgp-theme-midnight"]');
    expect(midnight.closest('label')?.textContent).toContain('Midnight');
    expect(q<HTMLInputElement>(picker, '[data-testid="tgp-theme-minimal"]').checked).toBe(true);

    midnight.click();
    expect(runtime.getTheme()).toBe('midnight');
    q<HTMLInputElement>(picker, '[data-testid="tgp-mode-dark"]').click();
    expect(runtime.getMode()).toBe('dark');
    expect(q<HTMLElement>(picker, '.tgp-swatch').getAttribute('data-tg-mode')).toBe('dark');

    const hex = q<HTMLInputElement>(picker, '[data-testid="tgp-hex"]');
    expect(q<HTMLLabelElement>(picker, `label[for="${hex.id}"]`).textContent).toBe('Other colour');
    hex.value = 'zzz';
    hex.dispatchEvent(new Event('change'));
    expect(hex.getAttribute('aria-invalid')).toBe('true');
    expect(runtime.getTheme()).toBe('midnight');
    hex.value = '0ea5e9';
    hex.dispatchEvent(new Event('change'));
    expect(runtime.getTheme()).toBe('custom');
    expect(personalizer.getColor()).toBe('#0ea5e9');
    expect(hex.hasAttribute('aria-invalid')).toBe(false);
    expect(q<HTMLInputElement>(picker, '[data-testid="tgp-theme-custom"]').checked).toBe(true);
  });

  it('hides the colour control when the custom theme is not offered', () => {
    const runtime = createRuntime({ themes: ['minimal'], defaultTheme: 'minimal', env: {} });
    const picker = mount();
    picker.controller = pickerController(runtime, createPersonalizer(runtime, { env: {} }), [
      'minimal',
    ]);
    document.body.append(picker);
    expect(picker.querySelector('[data-testid="tgp-hex"]')).toBeNull();
  });

  it('runs on its own from attributes, persisting to localStorage', () => {
    const picker = mount({ themes: 'minimal midnight custom', 'default-theme': 'midnight' });
    document.body.append(picker);
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('midnight');
    const well = q<HTMLInputElement>(picker, '[data-testid="tgp-color"]');
    well.value = '#10b981';
    well.dispatchEvent(new Event('input'));
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('custom');
    expect(localStorage.getItem('tg:theme')).toBe('custom');
    expect(JSON.parse(localStorage.getItem('tg:brand')!).color).toBe('#10b981');
  });
});
