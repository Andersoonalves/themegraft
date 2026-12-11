// @vitest-environment happy-dom
import './test-setup.js';
import { ApplicationInitStatus, PLATFORM_ID, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideThemeGraft, ThemeGraftService, type ThemeGraftConfig } from './public-api.js';
import { fakeSystemDark, MemoryStorage } from './test-helpers.js';

const root = () => document.documentElement;
const base: ThemeGraftConfig = { themes: ['minimal', 'midnight'], defaultTheme: 'minimal' };
let system: ReturnType<typeof fakeSystemDark>;
let storage: MemoryStorage;

function setup(config: Partial<ThemeGraftConfig> = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideThemeGraft({ ...base, storage, ...config }),
    ],
  });
  return TestBed.inject(ThemeGraftService);
}

beforeEach(() => {
  system = fakeSystemDark(false);
  vi.stubGlobal('matchMedia', system.matchMedia);
  storage = new MemoryStorage();
  root().removeAttribute('data-tg-theme');
  root().removeAttribute('data-tg-mode');
});
afterEach(() => vi.unstubAllGlobals());

describe('provideThemeGraft', () => {
  it('starts the runtime with the app, before anything injects the service', async () => {
    TestBed.configureTestingModule({ providers: [provideThemeGraft({ ...base, storage })] });
    await TestBed.inject(ApplicationInitStatus).donePromise;
    expect(root().getAttribute('data-tg-theme')).toBe('minimal');
    expect(root().getAttribute('data-tg-mode')).toBe('light');
  });

  it('fails clearly when the default theme is not in the list', () => {
    TestBed.configureTestingModule({
      providers: [provideThemeGraft({ themes: ['minimal'], defaultTheme: 'nope', storage })],
    });
    expect(() => TestBed.inject(ThemeGraftService)).toThrow(/Unknown default theme "nope"/);
  });
});

describe('ThemeGraftService', () => {
  it('exposes the default state as signals and the theme list', () => {
    const service = setup();
    expect(service.theme()).toBe('minimal');
    expect(service.mode()).toBe('system');
    expect(service.resolvedMode()).toBe('light');
    expect(service.themes).toEqual(['minimal', 'midnight']);
  });

  it('setTheme updates the signal, the attribute and the storage', () => {
    const service = setup();
    service.setTheme('midnight');
    expect(service.theme()).toBe('midnight');
    expect(root().getAttribute('data-tg-theme')).toBe('midnight');
    expect(storage.data.get('tg:theme')).toBe('midnight');
  });

  it('rejects unknown themes and invalid modes without changing state', () => {
    const service = setup();
    expect(() => service.setTheme('nope')).toThrow(/Unknown theme "nope"/);
    expect(() => service.setMode('purple' as never)).toThrow(/Invalid mode/);
    expect(service.theme()).toBe('minimal');
    expect(service.mode()).toBe('system');
  });

  it('setMode and toggleMode change the applied mode', () => {
    const service = setup();
    service.setMode('dark');
    expect(service.mode()).toBe('dark');
    expect(root().getAttribute('data-tg-mode')).toBe('dark');
    service.toggleMode();
    expect(service.mode()).toBe('light');
    expect(storage.data.get('tg:mode')).toBe('light');
  });

  it('follows the system preference while the mode is "system"', () => {
    const service = setup();
    expect(service.resolvedMode()).toBe('light');
    system.set(true);
    expect(service.resolvedMode()).toBe('dark');
    expect(root().getAttribute('data-tg-mode')).toBe('dark');
    expect(service.mode()).toBe('system');
    service.setMode('light');
    system.set(false);
    system.set(true);
    expect(service.resolvedMode()).toBe('light');
  });

  it('restores the stored choice, and ignores stored garbage', () => {
    storage.data.set('tg:theme', 'midnight');
    storage.data.set('tg:mode', 'dark');
    const service = setup();
    expect(service.theme()).toBe('midnight');
    expect(service.mode()).toBe('dark');

    TestBed.resetTestingModule();
    storage.data.set('tg:theme', 'deleted-theme');
    storage.data.set('tg:mode', 'purple');
    const fresh = setup();
    expect(fresh.theme()).toBe('minimal');
    expect(fresh.mode()).toBe('system');
  });

  it('honours defaultMode and storage: null (no persistence)', () => {
    const service = setup({ defaultMode: 'dark', storage: null });
    expect(service.mode()).toBe('dark');
    service.setTheme('midnight');
    expect(storage.calls).toEqual([]);
  });

  it('stops following the system preference after the injector is destroyed', () => {
    setup();
    expect(system.listeners.size).toBe(1);
    TestBed.resetTestingModule();
    expect(system.listeners.size).toBe(0);
  });
});

describe('on the server platform', () => {
  it('ignores a global document, storage and matchMedia even when they exist', () => {
    const matchMedia = vi.fn(system.matchMedia);
    vi.stubGlobal('matchMedia', matchMedia);
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        provideThemeGraft({ ...base, storage: storage }),
      ],
    });
    const service = TestBed.inject(ThemeGraftService);
    service.setTheme('midnight');
    service.setMode('dark');
    // State lives in memory only; the document, the storage and the media query stay untouched.
    expect(service.theme()).toBe('midnight');
    expect(service.resolvedMode()).toBe('dark');
    expect(root().hasAttribute('data-tg-theme')).toBe(false);
    expect(root().hasAttribute('data-tg-mode')).toBe(false);
    expect(storage.calls).toEqual([]);
    expect(matchMedia).not.toHaveBeenCalled();
  });
});

describe('customization axes', () => {
  beforeEach(() => {
    for (const a of ['density', 'button', 'nav']) root().removeAttribute(`data-tg-${a}`);
  });

  it('exposes axes as a signal, applies them on <html> and persists them', () => {
    const service = setup({ defaultAxes: { density: 'compact' } });
    expect(service.axes()).toEqual({ density: 'compact' });
    expect(root().getAttribute('data-tg-density')).toBe('compact');
    service.setAxis('button', 'pill');
    service.setAxes({ nav: 'inverse', density: null });
    expect(service.axes()).toEqual({ button: 'pill', nav: 'inverse' });
    expect(root().getAttribute('data-tg-button')).toBe('pill');
    expect(root().hasAttribute('data-tg-density')).toBe(false);
    expect(JSON.parse(storage.data.get('tg:axes')!)).toEqual({
      button: 'pill',
      nav: 'inverse',
      density: null,
    });
    service.resetAxes();
    expect(service.axes()).toEqual({ density: 'compact' });
  });
});

describe('settings (ADR 0023)', () => {
  const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));
  beforeEach(() => {
    for (const a of ['density', 'card']) root().removeAttribute(`data-tg-${a}`);
  });

  it('hydrates from initialState and exports a code another app imports', () => {
    const service = setup({ initialState: { theme: 'midnight', axes: { card: 'glass' } } });
    expect(service.theme()).toBe('midnight');
    expect(service.axes()).toEqual({ card: 'glass' });
    expect(storage.data.get('tg:theme')).toBe('midnight');
    const code = service.exportSettings();

    TestBed.resetTestingModule();
    storage = new MemoryStorage();
    const other = setup();
    expect(other.importSettings(code)).toBe(true);
    expect(other.theme()).toBe('midnight');
    expect(other.importSettings('garbage')).toBe(false);
  });

  it('previews, cancels, undoes and redoes through signals', async () => {
    const service = setup();
    const before = service.snapshot();
    service.apply({ theme: 'midnight' }, { persist: false });
    await tick();
    expect(service.theme()).toBe('midnight');
    expect(service.previewing()).toBe(true);
    service.restore(before);
    await tick();
    expect(service.previewing()).toBe(false);
    expect(service.canUndo()).toBe(false);

    service.setAxis('density', 'compact');
    await tick();
    expect(service.canUndo()).toBe(true);
    service.undo();
    await tick();
    expect(service.axes()).toEqual({});
    expect(service.canRedo()).toBe(true);
    service.redo();
    await tick();
    expect(service.axes()).toEqual({ density: 'compact' });
  });

  it('saves and lists presets as a signal', async () => {
    const service = setup({ storageKeys: { theme: 'tg:theme', mode: 'tg:mode', presets: 'my:p' } });
    service.setMode('dark');
    expect(service.savePreset('Night')).toBe(true);
    await tick();
    expect(service.presets().map((p) => p.name)).toEqual(['Night']);
    expect(storage.data.has('my:p')).toBe(true);
    service.setMode('light');
    expect(service.applyPreset('Night')).toBe(true);
    expect(service.mode()).toBe('dark');
    expect(service.deletePreset('Night')).toBe(true);
    await tick();
    expect(service.presets()).toEqual([]);
  });
});
