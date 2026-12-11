import { InjectionToken } from '@angular/core';
import type { AxisSelection, ModePreference, StorageLike } from '@themegraft/core/runtime';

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
  /**
   * Must match the anti-flash snippet's keys when they are customised. `brand` holds the end
   * user's generated theme (default `tg:brand`, ADR 0018); `axes` the customization axes
   * (default `tg:axes`, ADR 0021).
   */
  storageKeys?: { theme: string; mode: string; brand?: string; axes?: string };
  /** The app's choice per customization axis until the user picks (ADR 0021). */
  defaultAxes?: AxisSelection;
  /** Default `true`: add the axes stylesheet when the app does not load `axes.css` itself. */
  injectAxesCss?: boolean;
}

export const THEMEGRAFT_CONFIG = new InjectionToken<ThemeGraftConfig>('THEMEGRAFT_CONFIG');
