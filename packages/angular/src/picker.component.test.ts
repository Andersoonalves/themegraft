// @vitest-environment happy-dom
import './test-setup.js';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideThemeGraft, ThemeGraftPickerComponent, ThemeGraftService } from './public-api.js';
import { fakeSystemDark, MemoryStorage } from './test-helpers.js';

function setup(storage = new MemoryStorage()) {
  TestBed.configureTestingModule({
    providers: [
      provideThemeGraft({
        themes: ['minimal', 'midnight', 'custom'],
        defaultTheme: 'minimal',
        storage,
      }),
    ],
  });
  const fixture = TestBed.createComponent(ThemeGraftPickerComponent);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const input = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLInputElement;
  return { fixture, input, storage, service: TestBed.inject(ThemeGraftService) };
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', fakeSystemDark(false).matchMedia);
  document.getElementById('tg-custom-theme')?.remove();
});

describe('ThemeGraftPickerComponent', () => {
  it('renders <tg-theme-picker> driven by the service', () => {
    const { input, service } = setup();
    expect(customElements.get('tg-theme-picker')).toBeDefined();
    expect(input('tgp-theme-minimal').checked).toBe(true);

    input('tgp-theme-midnight').click();
    expect(service.theme()).toBe('midnight');
    input('tgp-mode-dark').click();
    expect([service.mode(), service.resolvedMode()]).toEqual(['dark', 'dark']);
  });

  it('a brand colour switches to the generated theme and updates the signals', () => {
    const { input, service, storage } = setup();
    const hex = input('tgp-hex');
    hex.value = '#e11d48';
    hex.dispatchEvent(new Event('change'));
    expect([service.theme(), service.brandColor()]).toEqual(['custom', '#e11d48']);
    expect(document.getElementById('tg-custom-theme')?.textContent).toContain('#e11d48');
    expect(JSON.parse(storage.data.get('tg:brand')!).color).toBe('#e11d48');
    expect(input('tgp-theme-custom').checked).toBe(true);
  });

  it('setBrandColor works without the picker', () => {
    TestBed.configureTestingModule({
      providers: [
        provideThemeGraft({
          themes: ['minimal', 'custom'],
          defaultTheme: 'minimal',
          storage: null,
        }),
      ],
    });
    const service = TestBed.inject(ThemeGraftService);
    service.setBrandColor('#0EA5E9');
    expect([service.theme(), service.brandColor()]).toEqual(['custom', '#0ea5e9']);
    expect(() => service.setBrandColor('nope')).toThrow(/not a colour/);
  });
});

describe('ThemeGraftPickerComponent Customize', () => {
  it('drives the axes signal', () => {
    const { fixture, service } = setup();
    const select = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="tgp-axis-card"]',
    ) as HTMLSelectElement;
    select.value = 'glass';
    select.dispatchEvent(new Event('change'));
    expect(service.axes()).toEqual({ card: 'glass' });
    service.resetAxes();
  });

  it('passes the axes limit to <tg-theme-picker>', () => {
    const limited = setup();
    limited.fixture.componentRef.setInput('axes', 'density nav');
    limited.fixture.detectChanges();
    const host = limited.fixture.nativeElement as HTMLElement;
    expect(host.querySelector('tg-theme-picker')!.getAttribute('axes')).toBe('density nav');
  });
});

describe('ThemeGraftPickerComponent complete (ADR 0025)', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('locale and labels inputs reach <tg-theme-picker>', () => {
    const { fixture } = setup();
    fixture.componentRef.setInput('locale', 'pt-BR');
    fixture.componentRef.setInput('labels', { keep: 'Usar este' });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const picker = host.querySelector('tg-theme-picker')!;
    expect(picker.getAttribute('locale')).toBe('pt-BR');
    expect(picker.getAttribute('url-param')).toBe('tg');
    expect(host.querySelector('legend')!.textContent).toBe('Tema');
    expect(host.querySelector('[data-testid="tgp-keep"]')!.textContent).toBe('Usar este');
  });

  it('undo, reset all, brand options and sidebar colour drive the service signals', async () => {
    const { input, service } = setup();
    const root = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
    input('tgp-theme-midnight').click();
    await tick();
    expect(service.canUndo()).toBe(true);
    root('tgp-undo').click();
    await tick();
    expect(service.theme()).toBe('minimal');

    const variant = root('tgp-variant') as HTMLSelectElement;
    variant.value = 'mono';
    variant.dispatchEvent(new Event('change'));
    expect(service.brandOptions()).toEqual({ variant: 'mono' });

    service.setAxis('nav', 'custom');
    const hex = root('tgp-nav-hex') as HTMLInputElement;
    hex.value = '#0f172a';
    hex.dispatchEvent(new Event('change'));
    expect(service.navColor()).toBe('#0f172a');

    root('tgp-reset-all').click();
    await tick();
    expect([service.theme(), service.navColor(), service.brandOptions()]).toEqual([
      'minimal',
      null,
      {},
    ]);
  });

  it('saves a look through the picker into the presets signal', async () => {
    const { service } = setup();
    const name = document.querySelector('[data-testid="tgp-look-name"]') as HTMLInputElement;
    name.value = 'Mine';
    name.closest('form')!.requestSubmit();
    await tick();
    expect(service.presets().map((p) => p.name)).toEqual(['Mine']);
  });
});
