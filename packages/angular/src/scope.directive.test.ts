// @vitest-environment happy-dom
import './test-setup.js';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideThemeGraft, ThemeGraftScopeDirective, ThemeGraftService } from './public-api.js';
import { fakeSystemDark, MemoryStorage } from './test-helpers.js';

@Component({
  imports: [ThemeGraftScopeDirective],
  template: `@if (show()) {
    <section id="scope" [tgScope]="id()" [tgScopeMode]="mode()" [tgScopeAxes]="axes()"></section>
  }`,
})
class HostComponent {
  // Signals: with zoneless change detection, plain fields would not be noticed.
  show = signal(true);
  id = signal('midnight');
  mode = signal<'light' | 'dark' | undefined>(undefined);
  axes = signal<Record<string, string> | undefined>(undefined);
}

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideThemeGraft({
        themes: ['minimal', 'midnight', 'enterprise'],
        defaultTheme: 'minimal',
        storage: new MemoryStorage(),
      }),
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = () => fixture.nativeElement.querySelector('#scope') as HTMLElement | null;
  return { fixture, el, service: TestBed.inject(ThemeGraftService) };
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', fakeSystemDark(false).matchMedia);
});

describe('tgScope', () => {
  it('gives the element its own theme and the page mode', () => {
    const { el } = setup();
    expect(el()?.getAttribute('data-tg-theme')).toBe('midnight');
    expect(el()?.getAttribute('data-tg-mode')).toBe('light');
  });

  it('follows the page mode when it changes, without touching the page theme', () => {
    const { el, service } = setup();
    service.setMode('dark');
    expect(el()?.getAttribute('data-tg-mode')).toBe('dark');
    expect(service.theme()).toBe('minimal');
  });

  it('reapplies when the input changes', () => {
    const { fixture, el } = setup();
    fixture.componentInstance.id.set('enterprise');
    fixture.detectChanges();
    expect(el()?.getAttribute('data-tg-theme')).toBe('enterprise');
  });

  it('tgScopeMode pins the scope to one mode', () => {
    const { fixture, el, service } = setup();
    fixture.componentInstance.mode.set('dark');
    fixture.detectChanges();
    service.setMode('light');
    expect(el()?.getAttribute('data-tg-mode')).toBe('dark');
  });

  it('removes the attributes and stops following when the element is destroyed', () => {
    const { fixture, el, service } = setup();
    const node = el() as HTMLElement;
    fixture.componentInstance.show.set(false);
    fixture.detectChanges();
    expect(el()).toBeNull();
    expect(node.hasAttribute('data-tg-theme')).toBe(false);
    service.setMode('dark');
    expect(node.hasAttribute('data-tg-mode')).toBe(false);
  });

  it('throws a clear error for an unknown scope theme', () => {
    const { fixture } = setup();
    fixture.componentInstance.id.set('nope');
    expect(() => fixture.detectChanges()).toThrow(/Unknown theme "nope"/);
  });
});

describe('tgScopeAxes', () => {
  it('sets only known axes on the scope element and clears them', () => {
    const { fixture, el } = setup();
    fixture.componentInstance.axes.set({ density: 'spacious', card: 'nope', evil: 'x' });
    fixture.detectChanges();
    expect(el()!.getAttribute('data-tg-density')).toBe('spacious');
    expect(el()!.hasAttribute('data-tg-card')).toBe(false);
    expect(el()!.hasAttribute('data-tg-evil')).toBe(false);
    fixture.componentInstance.axes.set({ button: 'caps' });
    fixture.detectChanges();
    expect(el()!.hasAttribute('data-tg-density')).toBe(false);
    expect(el()!.getAttribute('data-tg-button')).toBe('caps');
  });
});
