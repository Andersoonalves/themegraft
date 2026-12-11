// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPersonalizer, CUSTOM_STYLE_ID } from './personalize.js';
import { createRuntime, type StorageLike } from './runtime.js';
import {
  MAX_SETTINGS_CODE_LENGTH,
  createSettings,
  decodeSettings,
  encodeSettings,
  type SettingsOptions,
} from './settings.js';
import { antiFlashSnippet } from './snippet.js';

const THEMES = ['minimal', 'midnight', 'custom'];
const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike & { data: Map<string, string>; full: boolean } = {
    data,
    full: false,
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) {
      if (storage.full) throw new DOMException('quota', 'QuotaExceededError');
      data.set(k, v);
    },
  };
  return storage;
}

function setup(storage = fakeStorage(), options: SettingsOptions = {}) {
  const env = { document, storage };
  const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', env });
  const personalizer = createPersonalizer(runtime, { env });
  const settings = createSettings(runtime, personalizer, { env, ...options });
  return { storage, runtime, personalizer, settings };
}

/** base64url of any JSON, to forge codes. */
const forge = (value: unknown) =>
  'tg1.' + btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

afterEach(() => {
  document.getElementById(CUSTOM_STYLE_ID)?.remove();
  document.querySelectorAll('style[id^="tg-"]').forEach((s) => s.remove());
  for (const a of [...document.documentElement.attributes])
    if (a.name.startsWith('data-tg-')) document.documentElement.removeAttribute(a.name);
  history.replaceState(null, '', '/');
  localStorage.clear();
});

describe('settings codes', () => {
  it('round-trips theme, mode, axes and colours as a URL-safe code', () => {
    const code = encodeSettings({
      theme: 'midnight',
      mode: 'dark',
      axes: { density: 'compact', button: 'pill' },
      brand: '#0a84ff',
      navColor: null,
    });
    expect(code).toMatch(/^tg1\.[A-Za-z0-9_-]+$/);
    expect(decodeSettings(code, { themes: THEMES })).toEqual({
      theme: 'midnight',
      mode: 'dark',
      axes: { density: 'compact', button: 'pill' },
      brand: '#0a84ff',
      navColor: null,
    });
  });

  it('rejects what is not a settings code', () => {
    for (const bad of [42, null, '', 'tg2.e30', 'tg1.!!!', 'tg1.e30=', 'tg1.' + 'A'.repeat(3000)])
      expect(decodeSettings(bad, { themes: THEMES })).toBeNull();
    expect(decodeSettings(forge([1, 2]), { themes: THEMES })).toBeNull();
    expect(decodeSettings('tg1.bm90IGpzb24', { themes: THEMES })).toBeNull(); // "not json"
    expect(MAX_SETTINGS_CODE_LENGTH).toBe(2048);
  });

  it('drops every malicious or unknown field and keeps the valid ones', () => {
    const decoded = decodeSettings(
      forge({
        theme: 'evil" onload="alert(1)',
        mode: 'sepia',
        axes: { density: 'compact', radius: '0;}body{display:none', __proto__x: 'x', nope: 'y' },
        brand: 'red;background:url(https://evil.example/x)',
        navColor: 'rgb(10 20 30)',
        css: '[data-tg-theme]{--tg-color-primary:url(x)}',
        __proto__: { polluted: true },
      }),
      { themes: THEMES },
    );
    expect(decoded).toEqual({ axes: { density: 'compact' }, navColor: '#0a141e' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('accepts only themes from the configured list', () => {
    const code = encodeSettings({ theme: 'other-company' });
    expect(decodeSettings(code, { themes: THEMES })).toEqual({});
    expect(decodeSettings(code, { themes: (id) => id === 'other-company' })).toEqual({
      theme: 'other-company',
    });
  });
});

describe('createSettings', () => {
  it('exports the current look and imports it elsewhere', () => {
    const a = setup();
    a.personalizer.setColor('#ff5500');
    a.runtime.setMode('dark');
    a.runtime.setAxis('card', 'glass');
    const code = a.settings.exportSettings();
    a.settings.destroy();

    const b = setup();
    expect(b.settings.importSettings(code)).toBe(true);
    expect(b.settings.snapshot()).toMatchObject({
      theme: 'custom',
      mode: 'dark',
      axes: { card: 'glass' },
      brand: '#ff5500',
    });
    expect(b.storage.data.get('tg:theme')).toBe('custom');
    expect(JSON.parse(b.storage.data.get('tg:brand')!).color).toBe('#ff5500');
    expect(b.settings.importSettings('not a code')).toBe(false);
  });

  it('regenerates the brand CSS from the colour, never from the code', () => {
    const { settings } = setup();
    settings.importSettings(forge({ theme: 'custom', brand: '#123456', css: 'body{}' }));
    const css = document.getElementById(CUSTOM_STYLE_ID)!.textContent!;
    expect(css).toContain('[data-tg-theme="custom"]');
    expect(css).not.toContain('body{}');
  });

  it('previews without storing, then cancels or commits', () => {
    const { settings, storage } = setup();
    const before = settings.snapshot();
    settings.apply({ theme: 'midnight', axes: { radius: 'sharp' } }, { persist: false });
    expect(settings.isPreviewing()).toBe(true);
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('midnight');
    expect(storage.data.get('tg:theme')).toBeUndefined();

    settings.restore(before);
    expect(settings.isPreviewing()).toBe(false);
    expect(document.documentElement.getAttribute('data-tg-theme')).toBe('minimal');
    expect(document.documentElement.hasAttribute('data-tg-radius')).toBe(false);

    settings.apply({ theme: 'midnight' }, { persist: false });
    settings.commit();
    expect(storage.data.get('tg:theme')).toBe('midnight');
  });

  it('validates everything before changing anything', () => {
    const { settings } = setup();
    expect(() => settings.apply({ theme: 'midnight', mode: 'sepia' as never })).toThrow(/mode/);
    expect(() => settings.apply({ brand: 'nope' })).toThrow(/colour/);
    expect(() => settings.apply({ axes: { density: 'huge' as never } })).toThrow(/preset/);
    expect(() => settings.apply({ theme: 'unknown' })).toThrow(/Unknown theme/);
    expect(settings.snapshot().theme).toBe('minimal');
  });

  it('undoes and redoes one step per change, coalescing a change made in one task', async () => {
    const { settings, runtime, personalizer } = setup();
    runtime.setTheme('midnight');
    await tick();
    personalizer.setColor('#00aa55'); // Colour + theme switch: one step.
    await tick();
    runtime.setAxis('density', 'compact');
    await tick();
    expect(settings.canUndo()).toBe(true);

    expect(settings.undo()).toBe(true);
    await tick();
    expect(settings.snapshot().axes).toEqual({});
    expect(settings.undo()).toBe(true);
    await tick();
    expect(settings.snapshot().theme).toBe('midnight');
    expect(settings.canRedo()).toBe(true);
    expect(settings.redo()).toBe(true);
    await tick();
    expect(settings.snapshot().theme).toBe('custom');

    // A new change drops the redo branch.
    runtime.setMode('dark');
    await tick();
    expect(settings.canRedo()).toBe(false);
  });

  it('keeps at most historyLimit steps and skips previews', async () => {
    const { settings, runtime } = setup(fakeStorage(), { historyLimit: 2 });
    for (const mode of ['dark', 'light', 'dark'] as const) {
      runtime.setMode(mode);
      await tick();
    }
    settings.apply({ theme: 'midnight' }, { persist: false });
    await tick();
    expect(settings.undo()).toBe(true);
    await tick();
    expect(settings.undo()).toBe(true);
    await tick();
    expect(settings.undo()).toBe(false);
  });

  it('notifies once per change with the new settings', async () => {
    const { settings, personalizer } = setup();
    const listener = vi.fn();
    settings.subscribe(listener);
    personalizer.setColor('#336699');
    await tick();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]![0]).toMatchObject({ theme: 'custom', brand: '#336699' });
  });

  it('saves, lists, applies and deletes named looks', () => {
    const { settings, runtime, storage } = setup();
    runtime.setAxes({ density: 'spacious', card: 'flat' });
    expect(settings.savePreset('  Airy  ')).toBe(true);
    runtime.resetAxes();
    expect(settings.listPresets()).toEqual([
      expect.objectContaining({
        name: 'Airy',
        settings: expect.objectContaining({ axes: { density: 'spacious', card: 'flat' } }),
      }),
    ]);
    expect(JSON.parse(storage.data.get('tg:presets')!).Airy).toMatch(/^tg1\./);
    expect(settings.applyPreset('Airy')).toBe(true);
    expect(runtime.getAxes()).toEqual({ density: 'spacious', card: 'flat' });
    expect(settings.applyPreset('Missing')).toBe(false);
    expect(settings.deletePreset('Airy')).toBe(true);
    expect(settings.listPresets()).toEqual([]);
    expect(() => settings.savePreset('   ')).toThrow(/name/);
  });

  it('reports a full storage or preset limit without losing saved looks', () => {
    const { settings, storage } = setup(fakeStorage(), { maxPresets: 1 });
    expect(settings.savePreset('One')).toBe(true);
    expect(settings.savePreset('Two')).toBe(false); // Limit.
    expect(settings.savePreset('One')).toBe(true); // Replacing is fine.
    storage.full = true;
    expect(settings.deletePreset('One')).toBe(false); // Quota: the write failed.
    storage.full = false;
    expect(settings.listPresets().map((p) => p.name)).toEqual(['One']);
  });

  it('ignores tampered presets in storage', () => {
    const { settings } = setup(
      fakeStorage({
        'tg:presets': JSON.stringify({ ok: encodeSettings({ mode: 'dark' }), bad: 'x', n: 5 }),
      }),
    );
    expect(settings.listPresets()).toEqual([{ name: 'ok', settings: { mode: 'dark' } }]);
  });

  it('keeps presets in memory without storage', () => {
    const runtime = createRuntime({ themes: THEMES, defaultTheme: 'minimal', env: {} });
    const settings = createSettings(runtime, null, { env: {} });
    expect(settings.savePreset('Mine')).toBe(true);
    expect(settings.listPresets()).toHaveLength(1);
  });

  it('hydrates from initialState (server) and stores it, without an undo step', () => {
    const { settings, storage } = setup(fakeStorage(), {
      initialState: encodeSettings({ theme: 'midnight', axes: { font: 'serif' } }),
    });
    expect(settings.snapshot()).toMatchObject({ theme: 'midnight', axes: { font: 'serif' } });
    expect(storage.data.get('tg:theme')).toBe('midnight');
    expect(settings.canUndo()).toBe(false);

    const obj = setup(fakeStorage(), { initialState: { mode: 'dark', theme: 'nope' } });
    expect(obj.settings.snapshot()).toMatchObject({ theme: 'minimal', mode: 'dark' });
  });

  it('previews a ?tg= link without storing it', () => {
    history.replaceState(null, '', '/?tg=' + encodeSettings({ theme: 'midnight', mode: 'dark' }));
    const { settings, storage } = setup(fakeStorage(), { urlParam: 'tg' });
    expect(settings.snapshot()).toMatchObject({ theme: 'midnight', mode: 'dark' });
    expect(settings.isPreviewing()).toBe(true);
    expect(storage.data.get('tg:theme')).toBeUndefined();
  });
});

describe('cross-tab sync', () => {
  const storageEvent = (key: string | null) =>
    window.dispatchEvent(new StorageEvent('storage', { key }));

  it('follows another tab without writing back', () => {
    const storage = fakeStorage();
    const tab = setup(storage);
    const setItem = vi.spyOn(storage, 'setItem');
    storage.data.set('tg:theme', 'midnight');
    storage.data.set('tg:axes', JSON.stringify({ density: 'compact' }));
    storage.data.set('tg:brand', JSON.stringify({ color: '#aa0000', css: 'body{}' }));
    storageEvent('tg:theme');
    storageEvent('tg:brand');
    expect(tab.runtime.getTheme()).toBe('midnight');
    expect(tab.runtime.getAxes()).toEqual({ density: 'compact' });
    expect(tab.personalizer.getColor()).toBe('#aa0000');
    expect(document.getElementById(CUSTOM_STYLE_ID)!.textContent).not.toContain('body{}');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('ignores invalid values and unrelated keys from other tabs', () => {
    const storage = fakeStorage();
    const { runtime } = setup(storage);
    const listener = vi.fn();
    runtime.subscribe(listener);
    storage.data.set('tg:theme', 'evil');
    storageEvent('tg:theme');
    storageEvent('other');
    expect(runtime.getTheme()).toBe('minimal');
    expect(listener).not.toHaveBeenCalled();
  });

  it('stops listening on destroy', () => {
    const storage = fakeStorage();
    const { runtime } = setup(storage);
    runtime.destroy();
    storage.data.set('tg:theme', 'midnight');
    storageEvent(null);
    expect(runtime.getTheme()).toBe('minimal');
  });
});

describe('antiFlashSnippet urlParam', () => {
  const run = (code: string) => new Function(code)();

  it('paints theme, mode and axes of a ?tg= code over the stored ones', () => {
    localStorage.setItem('tg:theme', 'minimal');
    localStorage.setItem('tg:axes', JSON.stringify({ density: 'compact' }));
    const code = encodeSettings({ theme: 'midnight', mode: 'dark', axes: { radius: 'round' } });
    history.replaceState(null, '', '/?tg=' + code);
    run(antiFlashSnippet({ defaultTheme: 'minimal', themes: THEMES, axes: true, urlParam: 'tg' }));
    const html = document.documentElement;
    expect(html.getAttribute('data-tg-theme')).toBe('midnight');
    expect(html.getAttribute('data-tg-mode')).toBe('dark');
    expect(html.getAttribute('data-tg-radius')).toBe('round');
    expect(html.hasAttribute('data-tg-density')).toBe(false);
  });

  it('ignores a malicious code', () => {
    history.replaceState(
      null,
      '',
      '/?tg=' + forge({ theme: 'x" onload="y', mode: 'evil', axes: { radius: '0}body{' } }),
    );
    run(
      antiFlashSnippet({
        defaultTheme: 'minimal',
        defaultMode: 'light',
        axes: true,
        urlParam: 'tg',
      }),
    );
    const html = document.documentElement;
    expect(html.getAttribute('data-tg-theme')).toBe('minimal');
    expect(html.getAttribute('data-tg-mode')).toBe('light');
    expect(html.hasAttribute('data-tg-radius')).toBe(false);
  });

  it('does not change the snippet when urlParam is not set', () => {
    expect(antiFlashSnippet({ defaultTheme: 'minimal' })).not.toContain('URLSearchParams');
  });
});
