// @vitest-environment node
// Server behaviour (criterion 8): no browser global is read, and SSR renders without errors.
import '@angular/compiler';
import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { renderApplication } from '@angular/platform-server';
import { describe, expect, it, vi } from 'vitest';
import {
  provideThemeGraft,
  ThemeGraftPickerComponent,
  ThemeGraftScopeDirective,
  ThemeGraftService,
} from './public-api.js';

const accessed: string[] = [];

@Component({
  selector: 'app-root',
  imports: [ThemeGraftScopeDirective, ThemeGraftPickerComponent],
  template: `<p id="state">
      {{ service.theme() }}/{{ service.mode() }}/{{ service.resolvedMode() }}
    </p>
    <section id="scope" tgScope="midnight"></section>
    <themegraft-theme-picker />`,
})
class RootComponent {
  protected readonly service = inject(ThemeGraftService);
  constructor() {
    this.service.setTheme('enterprise'); // allowed on the server: in-memory only
  }
}

describe('server (Node, no DOM globals)', () => {
  it('renders, applies the scope as markup and never touches storage or matchMedia', async () => {
    for (const name of ['localStorage', 'matchMedia']) {
      vi.stubGlobal(name, new Proxy({}, { get: (_t, p) => accessed.push(`${name}.${String(p)}`) }));
    }
    const html = await renderApplication(
      (context) =>
        bootstrapApplication(
          RootComponent,
          {
            providers: [
              provideZonelessChangeDetection(),
              provideThemeGraft({
                themes: ['minimal', 'midnight', 'enterprise', 'custom'],
                defaultTheme: 'minimal',
                // Server hydration renders the user's mode; the URL is never read here.
                initialState: { mode: 'dark' },
                urlParam: 'tg',
              }),
            ],
          },
          context,
        ),
      { document: '<!doctype html><html><head></head><body><app-root></app-root></body></html>' },
    );
    vi.unstubAllGlobals();

    expect(html).toContain('enterprise/dark/dark');
    expect(html).toMatch(/<section[^>]*data-tg-theme="midnight"/);
    // The picker element is rendered empty and fills itself in on the client.
    expect(html).toContain('<tg-theme-picker');
    // The page root is left to the anti-flash snippet on the client.
    expect(html).not.toMatch(/<html[^>]*data-tg-theme/);
    expect(accessed).toEqual([]);
  });

  it('importing the package entry in Node does not throw', async () => {
    await expect(import('./public-api.js')).resolves.toHaveProperty('provideThemeGraft');
  });
});
