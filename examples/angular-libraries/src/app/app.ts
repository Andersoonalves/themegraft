import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import type { ModePreference } from '@themegraft/core/runtime';
import { Theme } from './theme';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <main class="shell">
      <header class="hero">
        <p class="eyebrow">ThemeGraft · Angular Material and PrimeNG</p>
        <h1>Component libraries, any theme</h1>
        <p class="lead">
          Stock Material and PrimeNG components. Their design tokens read
          <code>var(--tg-*)</code>, so a theme or mode switch restyles them live, with no change to
          the screens.
        </p>
      </header>
      <div class="toolbar">
        <nav class="tabs" aria-label="Library">
          <a routerLink="/material" routerLinkActive="active" ariaCurrentWhenActive="page">
            Angular Material
          </a>
          <a routerLink="/primeng" routerLinkActive="active" ariaCurrentWhenActive="page"
            >PrimeNG</a
          >
        </nav>
        <label class="field">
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
      <router-outlet />
    </main>
  `,
})
export class App {
  protected readonly theme = inject(Theme);
  protected readonly modes: { id: ModePreference; label: string }[] = [
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' },
    { id: 'system', label: 'System' },
  ];

  protected onTheme(event: Event): void {
    this.theme.setTheme((event.target as HTMLSelectElement).value);
  }
}
