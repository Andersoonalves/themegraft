// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRuntime, type RuntimeEnv, type StorageLike } from './runtime.js';

const THEMES = ['minimal', 'enterprise', 'midnight'];

function fakeStorage(
  initial: Record<string, string> = {},
): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

function fakeMedia(dark: boolean) {
  const listeners = new Set<() => void>();
  const media = {
    matches: dark,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    set(next: boolean) {
      media.matches = next;
      for (const l of listeners) l();
    },
    listeners,
  };
  return media;
}

function setup(opts: { stored?: Record<string, string>; dark?: boolean } = {}) {
  const storage = fakeStorage(opts.stored);
  const media = fakeMedia(opts.dark ?? false);
  const env: RuntimeEnv = {
    document,
    storage,
    matchMedia: () => media as unknown as MediaQueryList,
  };
  const runtime = createRuntime({ env, themes: THEMES, defaultTheme: 'minimal' });
  return { runtime, storage, media };
}

const html = () => document.documentElement;
const attrs = (el: Element = html()) => [
  el.getAttribute('data-tg-theme'),
  el.getAttribute('data-tg-mode'),
];

describe('createRuntime', () => {
  beforeEach(() => {
    html().removeAttribute('data-tg-theme');
    html().removeAttribute('data-tg-mode');
  });

  it('applies the default theme and system mode on <html>', () => {
    const { runtime } = setup({ dark: true });
    expect(attrs()).toEqual(['minimal', 'dark']);
    expect(runtime.getTheme()).toBe('minimal');
    expect(runtime.getMode()).toBe('system');
    expect(runtime.getResolvedMode()).toBe('dark');
  });

  it('switches theme and mode without reload and persists the choice', () => {
    const { runtime, storage } = setup();
    runtime.setTheme('midnight');
    runtime.setMode('dark');
    expect(attrs()).toEqual(['midnight', 'dark']);
    expect(storage.data.get('tg:theme')).toBe('midnight');
    expect(storage.data.get('tg:mode')).toBe('dark');
    runtime.toggleMode();
    expect(runtime.getMode()).toBe('light');
    expect(attrs()).toEqual(['midnight', 'light']);
  });

  it('restores the stored choice on start and ignores invalid stored values', () => {
    expect(
      setup({ stored: { 'tg:theme': 'enterprise', 'tg:mode': 'dark' } }).runtime.getTheme(),
    ).toBe('enterprise');
    expect(attrs()).toEqual(['enterprise', 'dark']);
    const { runtime } = setup({ stored: { 'tg:theme': 'hacked', 'tg:mode': 'sepia' } });
    expect([runtime.getTheme(), runtime.getMode()]).toEqual(['minimal', 'system']);
  });

  it('follows the system preference only while mode is system', () => {
    const { runtime, media } = setup();
    const listener = vi.fn();
    runtime.subscribe(listener);
    media.set(true);
    expect(attrs()).toEqual(['minimal', 'dark']);
    expect(listener).toHaveBeenLastCalledWith({
      theme: 'minimal',
      mode: 'system',
      resolvedMode: 'dark',
      axes: {},
    });
    runtime.setMode('light');
    media.set(false);
    media.set(true);
    expect(attrs()).toEqual(['minimal', 'light']);
  });

  it('notifies subscribers on change and stops after unsubscribe', () => {
    const { runtime } = setup();
    const listener = vi.fn();
    const off = runtime.subscribe(listener);
    runtime.setTheme('enterprise');
    runtime.setTheme('enterprise');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    runtime.setTheme('midnight');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown themes and modes', () => {
    const { runtime } = setup();
    expect(() => runtime.setTheme('nope')).toThrow(
      'Unknown theme "nope". Known: minimal, enterprise, midnight.',
    );
    expect(() => runtime.setMode('sepia' as 'light')).toThrow(/Invalid mode "sepia"/);
    expect(() => createRuntime({ env: {}, themes: THEMES, defaultTheme: 'x' })).toThrow();
    expect(() =>
      createRuntime({ env: {}, defaultTheme: 'minimal', defaultMode: 'auto' as 'light' }),
    ).toThrow('Invalid mode "auto"; use light, dark or system.');
  });

  it('scopes a theme to an element, following the page mode unless given one', () => {
    const { runtime } = setup();
    const card = document.createElement('section');
    const fixed = document.createElement('section');
    document.body.append(card, fixed);
    runtime.applyScope(card, 'midnight');
    runtime.applyScope(fixed, 'enterprise', 'dark');
    expect(attrs(card)).toEqual(['midnight', 'light']);
    runtime.setMode('dark');
    runtime.setMode('light');
    expect(attrs(card)).toEqual(['midnight', 'light']);
    runtime.setMode('dark');
    expect(attrs(card)).toEqual(['midnight', 'dark']);
    expect(attrs(fixed)).toEqual(['enterprise', 'dark']);
    expect(attrs()).toEqual(['minimal', 'dark']);
    runtime.removeScope(card);
    expect(attrs(card)).toEqual([null, null]);
    expect(() => runtime.applyScope(card, 'nope')).toThrow();
  });

  it('keeps working when storage throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const runtime = createRuntime({
      env: { document },
      storage: broken,
      defaultTheme: 'minimal',
      defaultMode: 'dark',
    });
    runtime.setTheme('midnight');
    expect(attrs()).toEqual(['midnight', 'dark']);
  });

  it('uses browser globals by default (localStorage, matchMedia)', () => {
    localStorage.setItem('tg:theme', 'enterprise');
    const runtime = createRuntime({ defaultTheme: 'minimal', defaultMode: 'light' });
    expect(attrs()).toEqual(['enterprise', 'light']);
    runtime.setTheme('midnight');
    expect(localStorage.getItem('tg:theme')).toBe('midnight');
    localStorage.clear();
    runtime.destroy();
  });

  it('destroy removes the system listener and subscribers', () => {
    const { runtime, media } = setup();
    const listener = vi.fn();
    runtime.subscribe(listener);
    runtime.destroy();
    expect(media.listeners.size).toBe(0);
    runtime.setTheme('midnight');
    expect(listener).not.toHaveBeenCalled();
  });
});
