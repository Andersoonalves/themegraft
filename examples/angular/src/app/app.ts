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
      <h1>ThemeGraft: Angular</h1>
      <div class="toolbar">
        <label>
          Theme
          <select data-testid="theme-select" (change)="onTheme($event)">
            @for (id of theme.themes; track id) {
              <option [value]="id" [selected]="id === theme.theme()">{{ id }}</option>
            }
          </select>
        </label>
        <div role="group" aria-label="Color mode" class="toolbar">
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
      <section class="card" data-testid="main-card">
        <h2>Page theme</h2>
        <p class="muted">This card follows the theme and mode of the whole page.</p>
        <div class="toolbar">
          <button type="button">Default</button><button type="button" class="danger">Danger</button>
        </div>
      </section>
      <section class="card" data-testid="scope-card" tgScope="enterprise">
        <h2>Scoped card</h2>
        <p class="muted">
          This card always uses the <code>enterprise</code> theme, in the page's mode.
        </p>
        <div class="toolbar">
          <button type="button">Default</button><button type="button" class="danger">Danger</button>
        </div>
      </section>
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
