import { Injectable, signal, type OnDestroy } from '@angular/core';
import { createRuntime, type ModePreference, type ThemeMode } from '@themegraft/core/runtime';

// This example runs Angular 21 (the last major whose PrimeNG is MIT), so it drives the
// framework-free runtime directly; on Angular 20 to 22, `provideThemeGraft()` from
// @themegraft/angular does the same. Options must match the anti-flash snippet
// (tooling/scripts/build-theme-css.mjs).
const THEMES = ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'] as const;
const runtime = createRuntime({
  themes: THEMES,
  defaultTheme: 'minimal',
  defaultMode: 'system',
});

@Injectable({ providedIn: 'root' })
export class Theme implements OnDestroy {
  readonly themes = THEMES;
  readonly theme = signal(runtime.getTheme());
  readonly mode = signal<ModePreference>(runtime.getMode());
  readonly resolvedMode = signal<ThemeMode>(runtime.getResolvedMode());
  private readonly unsubscribe = runtime.subscribe((state) => {
    this.theme.set(state.theme);
    this.mode.set(state.mode);
    this.resolvedMode.set(state.resolvedMode);
  });

  setTheme(id: string): void {
    runtime.setTheme(id);
  }

  setMode(mode: ModePreference): void {
    runtime.setMode(mode);
  }

  ngOnDestroy(): void {
    this.unsubscribe();
  }
}
