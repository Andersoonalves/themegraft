// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  CUSTOM_STYLE_ID,
  createPersonalizer,
  normalizeColor,
  pickerController,
  themeCssFromColor,
} from './personalize.js';
import { createRuntime, type StorageLike } from './runtime.js';
import { antiFlashSnippet } from './snippet.js';

const THEMES = ['minimal', 'midnight', 'custom'];

function fakeStorage(
  initial: Record<string, string> = {},
): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function setup(stored: Record<string, string> = {}) {
  const storage = fakeStorage(stored);
  const runtime = createRuntime({
    themes: THEMES,
    defaultTheme: 'minimal',
    env: { document, storage },
  });
  const personalizer = createPersonalizer(runtime, { env: { document, storage } });
  return { storage, runtime, personalizer };
}

const style = () => document.getElementById(CUSTOM_STYLE_ID);

describe('createPersonalizer', () => {
  afterEach(() => {
    style()?.remove();
    localStorage.clear();
  });

  it('applies a brand colour: injects the CSS, switches the theme, persists both', () => {
    const { storage, runtime, personalizer } = setup();
    const seen: (string | null)[] = [];
    personalizer.subscribe((c) => seen.push(c));
    personalizer.setColor('#7C3AED');
    expect(runtime.getTheme()).toBe('custom');
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('custom');
    expect(style()?.textContent).toBe(themeCssFromColor('#7c3aed'));
    expect(JSON.parse(storage.data.get('tg:brand')!)).toEqual({
      color: '#7c3aed',
      css: themeCssFromColor('#7c3aed'),
      options: {},
    });
    expect(storage.data.get('tg:theme')).toBe('custom');
    expect(seen).toEqual(['#7c3aed']);

    personalizer.setColor('#0ea5e9');
    expect(document.querySelectorAll(`#${CUSTOM_STYLE_ID}`)).toHaveLength(1);
    expect(style()?.textContent).toContain('--tg-color-primary:#0ea5e9');
  });

  it('restores the stored colour after a reload', () => {
    const first = setup();
    first.personalizer.setColor('#e11d48');
    style()?.remove();
    const second = setup(Object.fromEntries(first.storage.data));
    expect(second.runtime.getTheme()).toBe('custom');
    expect(second.personalizer.getColor()).toBe('#e11d48');
    expect(style()?.textContent).toBe(themeCssFromColor('#e11d48'));
  });

  it('ignores a tampered store and regenerates the CSS from the colour alone', () => {
    const { personalizer } = setup({
      'tg:brand': JSON.stringify({ color: 'red;}body{display:none', css: 'body{display:none}' }),
    });
    expect(personalizer.getColor()).toBeNull();
    expect(style()).toBeNull();
    const ok = setup({ 'tg:brand': JSON.stringify({ color: '#123456', css: 'body{x:y}' }) });
    expect(ok.personalizer.getColor()).toBe('#123456');
    expect(style()?.textContent).not.toContain('body{');
  });

  it('falls back to the default colour when the custom theme is stored without one', () => {
    const { personalizer } = setup({ 'tg:theme': 'custom' });
    expect(personalizer.getColor()).toBe('#6d5efc');
    expect(style()?.textContent).toContain('[data-tg-theme="custom"]');
  });

  it('rejects what is not a colour and leaves state alone', () => {
    const { runtime, personalizer } = setup();
    expect(() => personalizer.setColor('nope')).toThrow(/not a colour/);
    expect(runtime.getTheme()).toBe('minimal');
    expect(normalizeColor('#ABC')).toBe('#aabbcc');
    expect(normalizeColor(42)).toBeUndefined();
  });

  it('runs without a document or storage (server)', () => {
    const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', env: {} });
    const personalizer = createPersonalizer(runtime, { env: {} });
    personalizer.setColor('#10b981');
    expect([runtime.getTheme(), personalizer.getColor()]).toEqual(['custom', '#10b981']);
  });

  it('pickerController notifies on theme, mode and colour changes', () => {
    const { runtime, personalizer } = setup();
    const controller = pickerController(runtime, personalizer, THEMES);
    let calls = 0;
    const off = controller.subscribe(() => calls++);
    controller.setMode('dark');
    controller.setTheme('midnight');
    controller.setColor('#f59e0b');
    expect(calls).toBe(4); // mode, theme, then colour: theme switch + colour
    off();
    controller.setMode('light');
    expect(calls).toBe(4);
  });

  it('the anti-flash snippet paints the stored theme before any script', () => {
    localStorage.setItem('tg:theme', 'custom');
    localStorage.setItem(
      'tg:brand',
      JSON.stringify({ color: '#7c3aed', css: themeCssFromColor('#7c3aed') }),
    );
    new Function(
      antiFlashSnippet({ defaultTheme: 'minimal', themes: THEMES, customTheme: true }),
    )();
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('custom');
    expect(style()?.textContent).toBe(themeCssFromColor('#7c3aed'));
  });
});
