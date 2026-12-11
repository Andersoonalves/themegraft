// End-user personalization at runtime (ADR 0018): a theme generated from a brand colour, applied
// by injecting its CSS, persisted next to the runtime's choice. Safe to import on a server.
import {
  CUSTOM_THEME_ID,
  NAV_COLOR_TOKENS,
  THEME_CONTRAST_LEVELS,
  THEME_VARIANTS,
  navColorTokens,
  themeCssFromColor,
  type ThemeContrast,
  type ThemeFromColorOptions,
  type ThemeVariant,
} from './brand.js';
import { navCustomVar } from './axes.js';
import { parseColor, toHex } from './color.js';
import { CUSTOM_STYLE_ID, STORAGE_KEYS } from './constants.js';
import { browserEnv, type RuntimeEnv, type StorageLike } from './env.js';
import type { AxisName, AxisSelection, AxisValue } from './axes.js';
import type { ThemeRuntime } from './runtime.js';
import type { SettingsController } from './settings.js';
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

/**
 * How the brand colour becomes a theme (ADR 0024): the `themeFromColor` options the end user can
 * change. Stored with the colour; an option left out takes its default.
 */
export type BrandOptions = Pick<
  ThemeFromColorOptions,
  'neutral' | 'contrast' | 'variant' | 'saturation'
>;

/**
 * Keeps the valid brand options of an untrusted value (storage, a settings code): `neutral` as
 * `#rrggbb`, a known `contrast` and `variant`, `saturation` from 0 to 2. Everything else is dropped.
 */
export function sanitizeBrandOptions(input: unknown): BrandOptions {
  const o = (
    typeof input === 'object' && input !== null && !Array.isArray(input) ? input : {}
  ) as Record<string, unknown>;
  const out: BrandOptions = {};
  const neutral = normalizeColor(o.neutral);
  if (neutral) out.neutral = neutral;
  if (typeof o.contrast === 'string' && Object.hasOwn(THEME_CONTRAST_LEVELS, o.contrast))
    out.contrast = o.contrast as ThemeContrast;
  if ((THEME_VARIANTS as readonly unknown[]).includes(o.variant))
    out.variant = o.variant as ThemeVariant;
  if (typeof o.saturation === 'number' && o.saturation >= 0 && o.saturation <= 2)
    out.saturation = o.saturation;
  return out;
}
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

export interface ColorOptions {
  /** Default `true`. `false` applies for this page only (a preview). */
  persist?: boolean;
  /**
   * Default `true`: `setColor` switches to the custom theme, `setNavColor` selects the
   * `nav: custom` axis. `false` only paints the colour.
   */
  activate?: boolean;
}

export interface Personalizer {
  readonly themeId: string;
  /** Last brand colour (`#rrggbb`), or `null` before any. */
  getColor(): string | null;
  /** How the colour becomes a theme (neutral, contrast, variant, saturation); a copy. */
  getColorOptions(): BrandOptions;
  /**
   * Replaces the brand options and regenerates the custom theme with them (from the current
   * colour, or the default one). Stored with the colour unless `persist: false`; never switches
   * the theme. Throws on an unknown or invalid option.
   */
  setColorOptions(next: BrandOptions, options?: Pick<ColorOptions, 'persist'>): void;
  /**
   * Generates the theme for `color`, applies it, stores it and switches the runtime to it.
   * `persist: false` applies without storing (a preview); `activate: false` keeps the theme.
   */
  setColor(color: string, options?: ColorOptions): void;
  /** Custom sidebar colour (`#rrggbb`), or `null` when none is set. */
  getNavColor(): string | null;
  /**
   * Gives the sidebar this colour (ADR 0024): sets the `navColorTokens(color)` variables on
   * `<html>`, stores the colour and selects the `nav: custom` axis. `null` clears it and puts the
   * `nav` axis back to the theme.
   */
  setNavColor(color: string | null, options?: ColorOptions): void;
  /** Stores the current colours (ends a `persist: false` preview). */
  persist(): void;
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

  const readBrand = (): { color: string | null; options: BrandOptions } => {
    try {
      const raw = JSON.parse(storage?.getItem(key) ?? 'null') as {
        color?: unknown;
        options?: unknown;
      } | null;
      return {
        color: normalizeColor(raw?.color) ?? null,
        options: sanitizeBrandOptions(raw?.options),
      };
    } catch {
      return { color: null, options: {} }; // Unreadable or blocked storage: start without one.
    }
  };
  let { color, options: brandOptions } = readBrand();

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
  const store = (k: string, value: unknown) => {
    try {
      storage?.setItem(k, JSON.stringify(value));
    } catch {
      // Quota or blocked storage: the colour still applies for this page.
    }
  };
  let css = '';
  const apply = (next: string, persist = true) => {
    css = themeCssFromColor(next, { ...brandOptions, id: themeId });
    inject(css);
    // The CSS rides along so the anti-flash snippet can paint it before any script loads.
    if (persist) store(key, { color: next, css, options: brandOptions });
  };

  const navKey = options.navStorageKey ?? STORAGE_KEYS.nav;
  const readColor = (k: string): string | null => {
    try {
      return (
        normalizeColor((JSON.parse(storage?.getItem(k) ?? 'null') as { color?: unknown })?.color) ??
        null
      );
    } catch {
      return null; // Unreadable or blocked storage: no colour.
    }
  };
  let navColor = readColor(navKey);
  const navVars = (): Record<string, string> => {
    const tokens = navColor ? navColorTokens(navColor) : undefined;
    return tokens
      ? Object.fromEntries(NAV_COLOR_TOKENS.map((t) => [navCustomVar(t), tokens[t]]))
      : {};
  };
  // The variables ride along so the anti-flash snippet can paint the sidebar before any script.
  const storeNav = () => store(navKey, { color: navColor, vars: navVars() });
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

  const notify = () => {
    for (const listener of listeners) listener(color);
  };
  // Another tab changed a colour: regenerate from the stored colour (never its stored CSS), and
  // only read, so tabs never ping-pong.
  const view = doc?.defaultView;
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== key && event.key !== navKey) return;
    const next = readBrand();
    const nextNav = readColor(navKey);
    const optionsChanged = JSON.stringify(next.options) !== JSON.stringify(brandOptions);
    if (next.color === color && nextNav === navColor && !optionsChanged) return;
    brandOptions = next.options;
    if (next.color && (next.color !== color || optionsChanged)) apply(next.color, false);
    color = next.color ?? color;
    navColor = nextNav;
    paintNav();
    notify();
  };
  if (storage) view?.addEventListener('storage', onStorage);

  return {
    themeId,
    getColor: () => color,
    setColor(input, opts = {}) {
      const next = normalizeColor(input);
      if (!next) throw new TypeError(`"${String(input)}" is not a colour; use #rrggbb.`);
      apply(next, opts.persist !== false);
      if (opts.activate !== false) runtime.setTheme(themeId);
      if (next === color) return;
      color = next;
      notify();
    },
    getColorOptions: () => ({ ...brandOptions }),
    setColorOptions(next, opts = {}) {
      const clean = sanitizeBrandOptions(next);
      const given = Object.entries(next ?? {}).filter(([, v]) => v !== undefined);
      if (given.length !== Object.keys(clean).length)
        throw new TypeError(
          'Invalid colour options: neutral is a colour, contrast standard|medium|high, ' +
            `variant ${THEME_VARIANTS.join('|')}, saturation 0 to 2.`,
        );
      brandOptions = clean;
      if (color || runtime.getTheme() === themeId) {
        color ??= normalizeColor(options.defaultColor) ?? DEFAULT_BRAND_COLOR;
        apply(color, opts.persist !== false);
      }
      notify();
    },
    getNavColor: () => navColor,
    setNavColor(input, opts = {}) {
      const next = input === null ? null : normalizeColor(input);
      if (next === undefined)
        throw new TypeError(`"${String(input)}" is not a colour; use #rrggbb.`);
      navColor = next;
      paintNav();
      if (opts.persist !== false) storeNav();
      if (opts.activate !== false) runtime.setAxis('nav', next ? 'custom' : null);
      notify();
    },
    persist() {
      if (color) store(key, { color, css, options: brandOptions });
      storeNav();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      view?.removeEventListener('storage', onStorage);
      listeners.clear();
    },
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
  /** Several axes in one change (one undo step), for style looks (ADR 0026). */
  setAxes?(selection: { [A in AxisName]?: AxisValue<A> | null }): void;
  /** Sidebar colour for `nav: custom` (ADR 0024). Without these the picker hides it. */
  getNavColor?(): string | null;
  setNavColor?(color: string | null): void;
  /** Brand options (ADR 0025). Without these the picker hides "Colour options". */
  getColorOptions?(): BrandOptions;
  setColorOptions?(options: BrandOptions): void;
  /**
   * Share codes and links, preview, undo/redo, saved looks and reset all (ADR 0023). Without it
   * the picker hides those controls.
   */
  readonly settings?: SettingsController;
  /** Called after any of the above changes. */
  subscribe(listener: () => void): () => void;
}

/**
 * Joins a runtime, a personalizer and (optionally) a settings controller into what the picker
 * needs. With `settings` the picker also offers share, preview, undo/redo, saved looks and reset.
 */
export function pickerController(
  runtime: ThemeRuntime,
  personalizer: Personalizer,
  themes: readonly string[],
  settings?: SettingsController,
): ThemePickerController {
  return {
    ...(settings ? { settings } : {}),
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
    setAxes: runtime.setAxes,
    getNavColor: personalizer.getNavColor,
    setNavColor: (color) => personalizer.setNavColor(color),
    getColorOptions: personalizer.getColorOptions,
    setColorOptions: (options) => personalizer.setColorOptions(options),
    subscribe(listener) {
      const offs = [runtime.subscribe(() => listener()), personalizer.subscribe(() => listener())];
      // History, preview and saved looks change after the step settles.
      if (settings) offs.push(settings.subscribe(() => listener()));
      return () => offs.forEach((off) => off());
    },
  };
}
