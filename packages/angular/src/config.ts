import { InjectionToken } from '@angular/core';
import type { AxisSelection, ModePreference, StorageLike } from '@themegraft/core/runtime';
import type { ThemeSettings } from '@themegraft/core/settings';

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
  storageKeys?: {
    theme: string;
    mode: string;
    brand?: string;
    axes?: string;
    nav?: string;
    /** Saved looks (default `tg:presets`, ADR 0023). */
    presets?: string;
  };
  /** The app's choice per customization axis until the user picks (ADR 0021). */
  defaultAxes?: AxisSelection;
  /** Default `true`: add the axes stylesheet when the app does not load `axes.css` itself. */
  injectAxesCss?: boolean;
  /**
   * The user's settings from your server, applied and stored on start (cross-device sync,
   * ADR 0023): a settings code or an object. Also applied on the server, so SSR renders them.
   */
  initialState?: Partial<ThemeSettings> | string;
  /** Previews a settings code from this query parameter (`?tg=`) on start. Off by default. */
  urlParam?: string;
  /** Undo steps kept. Default 50. */
  historyLimit?: number;
}

export const THEMEGRAFT_CONFIG = new InjectionToken<ThemeGraftConfig>('THEMEGRAFT_CONFIG');
