import { InjectionToken } from '@angular/core';
import type { ModePreference, StorageLike } from '@themegraft/core/runtime';

/** Options for `provideThemeGraft`; same meaning as the core runtime options (ADR 0009). */
export interface ThemeGraftConfig {
  /** Theme ids the app ships CSS for. `setTheme` rejects anything else. */
  themes: readonly string[];
  /** Used when nothing valid is stored. Must be in `themes`. */
  defaultTheme: string;
  /** Default `system`. */
  defaultMode?: ModePreference;
  /** Default `localStorage` in the browser. `null` turns persistence off. */
  storage?: StorageLike | null;
  /** Must match the anti-flash snippet's keys when they are customised. */
  storageKeys?: { theme: string; mode: string };
}

export const THEMEGRAFT_CONFIG = new InjectionToken<ThemeGraftConfig>('THEMEGRAFT_CONFIG');
