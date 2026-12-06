import { Component, inject } from '@angular/core';
import {
  ThemeGraftScopeDirective,
  ThemeGraftService,
  type ModePreference,
} from '@themegraft/angular';

@Component({
  selector: 'app-root',
  imports: [ThemeGraftScopeDirective],
  template: `
    <main>
      <header class="hero">
        <p class="eyebrow">ThemeGraft · Angular example</p>
        <h1>One page, six themes</h1>
        <p class="lead">
          Pick a theme and a mode. Only two attributes on <code>&lt;html&gt;</code> change: every
          color, font, radius, shadow and duration here comes from <code>var(--tg-*)</code>.
        </p>
      </header>
      <div class="toolbar panel">
        <label class="select-field">
          <span>Theme</span>
          <select data-testid="theme-select" (change)="onTheme($event)">
            @for (id of theme.themes; track id) {
              <option [value]="id" [selected]="id === theme.theme()">{{ id }}</option>
            }
          </select>
        </label>
        <div role="group" aria-label="Color mode" class="segmented">
          @for (m of modes; track m.id) {
            <button
              type="button"
              [attr.data-testid]="'mode-' + m.id"
              [attr.aria-pressed]="theme.mode() === m.id"
              (click)="theme.setMode(m.id)"
            >
              {{ m.label }}
            </button>
          }
        </div>
        <span class="badge" data-testid="state" aria-live="polite">
          {{ theme.theme() }} / {{ theme.mode() }} / {{ theme.resolvedMode() }}
        </span>
      </div>
      <div class="cards">
        <section class="card" data-testid="main-card">
          <div class="card-head">
            <h2>Page theme</h2>
            <span class="chip">Follows the page</span>
          </div>
          <p class="muted">This card follows the theme and mode of the whole page.</p>
          <div class="stat">
            <span class="stat-value">$48,210</span><span class="delta">+12.4%</span>
          </div>
          <div class="meter" aria-hidden="true"><span></span></div>
          <div class="toolbar">
            <button type="button" class="primary">Primary</button>
            <button type="button">Default</button>
            <button type="button" class="danger">Danger</button>
          </div>
        </section>
        <section class="card" data-testid="scope-card" tgScope="enterprise">
          <div class="card-head">
            <h2>Scoped card</h2>
            <span class="chip">Always enterprise</span>
          </div>
          <p class="muted">
            This card always uses the <code>enterprise</code> theme, in the page's mode.
          </p>
          <div class="stat">
            <span class="stat-value">1,284</span><span class="delta">+38</span>
          </div>
          <div class="meter" aria-hidden="true"><span></span></div>
          <div class="toolbar">
            <button type="button" class="primary">Primary</button>
            <button type="button">Default</button>
            <button type="button" class="danger">Danger</button>
          </div>
        </section>
      </div>
    </main>
  `,
})
export class App {
  protected readonly theme = inject(ThemeGraftService);
  protected readonly modes: { id: ModePreference; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'system', label: 'System' },
  ];

  protected onTheme(event: Event): void {
    this.theme.setTheme((event.target as HTMLSelectElement).value);
  }
}
