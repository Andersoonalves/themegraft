// End-user personalization at runtime (ADR 0018): a theme generated from a brand colour, applied
// by injecting its CSS, persisted next to the runtime's choice. Safe to import on a server.
import { CUSTOM_THEME_ID, NAV_COLOR_TOKENS, navColorTokens, themeCssFromColor } from './brand.js';
import { navCustomVar } from './axes.js';
import { parseColor, toHex } from './color.js';
import { CUSTOM_STYLE_ID, STORAGE_KEYS } from './constants.js';
import { browserEnv, type RuntimeEnv, type StorageLike } from './env.js';
import type { AxisName, AxisSelection, AxisValue } from './axes.js';
import type { ThemeRuntime } from './runtime.js';
import type { ModePreference, ThemeMode } from './types.js';

export {
  CUSTOM_THEME_ID,
  NAV_COLOR_TOKENS,
  navColorTokens,
  themeCssFromColor,
  themeFromColor,
  type NavColorTokens,
  type ThemeContrast,
  type ThemeFromColorOptions,
  type ThemeVariant,
} from './brand.js';

export { CUSTOM_STYLE_ID } from './constants.js';
/** Brand colour used when the custom theme is chosen before any colour. */
export const DEFAULT_BRAND_COLOR = '#6d5efc';

export interface PersonalizerOptions {
  /** Id the generated theme gets; the runtime must know it. Default `custom`. */
  themeId?: string;
  /** Default: the browser globals when they exist, else nothing (server: in memory only). */
  env?: RuntimeEnv;
  /** Overrides `env.storage`. `null` turns persistence off. */
  storage?: StorageLike | null;
  /** Default `tg:brand` (must match the anti-flash snippet's `customTheme` key). */
  storageKey?: string;
  /** Where the sidebar colour is kept. Default `tg:nav`. */
  navStorageKey?: string;
  /** Colour used when the custom theme is active but none is stored. */
  defaultColor?: string;
}

export interface Personalizer {
  readonly themeId: string;
  /** Last brand colour (`#rrggbb`), or `null` before any. */
  getColor(): string | null;
  /** Generates the theme for `color`, applies it, stores it and switches the runtime to it. */
  setColor(color: string): void;
  /** Custom sidebar colour (`#rrggbb`), or `null` when none is set. */
  getNavColor(): string | null;
  /**
   * Gives the sidebar this colour (ADR 0024): sets the `navColorTokens(color)` variables on
   * `<html>`, stores the colour and selects the `nav: custom` axis. `null` clears it and puts the
   * `nav` axis back to the theme.
   */
  setNavColor(color: string | null): void;
  subscribe(listener: (color: string | null) => void): () => void;
  destroy(): void;
}

/** Normalises a user colour to `#rrggbb` (alpha dropped); `undefined` when it is not a colour. */
export function normalizeColor(input: unknown): string | undefined {
  const c = typeof input === 'string' ? parseColor(input) : undefined;
  return c && toHex({ ...c, a: 1 });
}

/**
 * Lets the end user brand the app with one colour. Restores the stored colour on start and keeps
 * the `<style id="tg-custom-theme">` in step; theme and mode stay with `runtime`.
 */
export function createPersonalizer(
  runtime: ThemeRuntime,
  options: PersonalizerOptions = {},
): Personalizer {
  const env = options.env ?? browserEnv();
  const storage = options.storage !== undefined ? options.storage : (env.storage ?? null);
  const key = options.storageKey ?? STORAGE_KEYS.brand;
  const themeId = options.themeId ?? CUSTOM_THEME_ID;
  const doc = env.document;
  const listeners = new Set<(color: string | null) => void>();

  let stored: unknown;
  try {
    stored = (JSON.parse(storage?.getItem(key) ?? 'null') as { color?: unknown } | null)?.color;
  } catch {
    // Unreadable or blocked storage: start without a colour.
  }
  let color = normalizeColor(stored) ?? null;

  const inject = (css: string) => {
    if (!doc) return;
    let style = doc.getElementById(CUSTOM_STYLE_ID);
    if (!style) {
      style = doc.createElement('style');
      style.id = CUSTOM_STYLE_ID;
      doc.head.append(style);
    }
    style.textContent = css;
  };
  const apply = (next: string) => {
    const css = themeCssFromColor(next, { id: themeId });
    inject(css);
    try {
      // The CSS rides along so the anti-flash snippet can paint it before any script loads.
      storage?.setItem(key, JSON.stringify({ color: next, css }));
    } catch {
      // Quota or blocked storage: the colour still applies for this page.
    }
  };

  const navKey = options.navStorageKey ?? STORAGE_KEYS.nav;
  let navColor: string | null = null;
  try {
    navColor =
      normalizeColor(
        (JSON.parse(storage?.getItem(navKey) ?? 'null') as { color?: unknown })?.color,
      ) ?? null;
  } catch {
    // Unreadable stored colour: no custom sidebar.
  }
  const paintNav = () => {
    const style = doc?.documentElement.style;
    if (!style) return;
    const tokens = navColor ? navColorTokens(navColor) : undefined;
    for (const path of NAV_COLOR_TOKENS) {
      if (tokens) style.setProperty(navCustomVar(path), tokens[path]);
      else style.removeProperty(navCustomVar(path));
    }
  };
  if (navColor) paintNav();

  if (color) apply(color);
  else if (runtime.getTheme() === themeId) {
    color = normalizeColor(options.defaultColor) ?? DEFAULT_BRAND_COLOR;
    apply(color);
  }

  return {
    themeId,
    getColor: () => color,
    setColor(input) {
      const next = normalizeColor(input);
      if (!next) throw new TypeError(`"${String(input)}" is not a colour; use #rrggbb.`);
      apply(next);
      runtime.setTheme(themeId);
      if (next === color) return;
      color = next;
      for (const listener of listeners) listener(color);
    },
    getNavColor: () => navColor,
    setNavColor(input) {
      const next = input === null ? null : normalizeColor(input);
      if (next === undefined)
        throw new TypeError(`"${String(input)}" is not a colour; use #rrggbb.`);
      navColor = next;
      paintNav();
      try {
        storage?.setItem(navKey, JSON.stringify({ color: next }));
      } catch {
        // Quota or blocked storage: the colour still applies for this page.
      }
      runtime.setAxis('nav', next ? 'custom' : null);
      for (const listener of listeners) listener(color);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy: () => listeners.clear(),
  };
}

/** What `<tg-theme-picker>` drives: theme, mode and brand colour. */
export interface ThemePickerController {
  /** Theme ids offered; the custom theme shows up (with a colour control) when listed here. */
  readonly themes: readonly string[];
  readonly customThemeId: string;
  getTheme(): string;
  setTheme(id: string): void;
  getMode(): ModePreference;
  setMode(mode: ModePreference): void;
  getResolvedMode(): ThemeMode;
  getColor(): string | null;
  setColor(color: string): void;
  /** Customization axes in effect (ADR 0021). Without these the picker hides "Customize". */
  getAxes?(): AxisSelection;
  setAxis?<A extends AxisName>(axis: A, value: AxisValue<A> | null): void;
  /** Called after any of the above changes. */
  subscribe(listener: () => void): () => void;
}

/** Joins a runtime and a personalizer into what the picker needs. */
export function pickerController(
  runtime: ThemeRuntime,
  personalizer: Personalizer,
  themes: readonly string[],
): ThemePickerController {
  return {
    themes,
    customThemeId: personalizer.themeId,
    getTheme: runtime.getTheme,
    setTheme: runtime.setTheme,
    getMode: runtime.getMode,
    setMode: runtime.setMode,
    getResolvedMode: runtime.getResolvedMode,
    getColor: personalizer.getColor,
    setColor: personalizer.setColor,
    getAxes: runtime.getAxes,
    setAxis: runtime.setAxis,
    subscribe(listener) {
      const offs = [runtime.subscribe(() => listener()), personalizer.subscribe(() => listener())];
      return () => offs.forEach((off) => off());
    },
  };
}
