import { MODE_ATTRIBUTE, STORAGE_KEYS, THEME_ATTRIBUTE, THEME_ID_PATTERN } from './constants.js';
import {
  AXES_SENTINEL,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  isAxisValue,
  sanitizeAxes,
  type AxisName,
  type AxisSelection,
  type AxisValue,
} from './axes.js';
import { browserEnv, type RuntimeEnv, type StorageLike } from './env.js';
import type { ModePreference, ThemeMode } from './types.js';

export type { ModePreference, ThemeMode } from './types.js';
export type { RuntimeEnv, StorageLike } from './env.js';
export {
  AXES,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  isAxisValue,
  sanitizeAxes,
  type AxisDefinition,
  type AxisName,
  type AxisSelection,
  type AxisValue,
} from './axes.js';

/** `id` of the `<style>` the runtime adds when the axes stylesheet is not loaded (ADR 0021). */
export const AXES_STYLE_ID = 'tg-axes';

export interface RuntimeOptions {
  /** Theme used when nothing valid is stored. */
  defaultTheme: string;
  /** Mode used when nothing valid is stored. Default: `system`. */
  defaultMode?: ModePreference;
  /** Known theme ids; `setTheme` rejects others and stored unknown ids are ignored. */
  themes?: readonly string[];
  /** Defaults to the browser globals when they exist, else nothing (server: in-memory only). */
  env?: RuntimeEnv;
  /** Overrides `env.storage`. `null` turns persistence off. */
  storage?: StorageLike | null;
  /**
   * Default: `{ theme: 'tg:theme', mode: 'tg:mode', axes: 'tg:axes' }` (must match the
   * anti-flash snippet).
   */
  storageKeys?: { theme: string; mode: string; axes?: string };
  /**
   * The app's own choice per customization axis (ADR 0021), used until the user picks. An axis
   * left out follows the theme.
   */
  defaultAxes?: AxisSelection;
  /**
   * Adds the axes stylesheet (`<style id="tg-axes">`) when an axis is applied and the page does
   * not load `@themegraft/core/axes.css` itself. Default `true`.
   */
  injectAxesCss?: boolean;
}

export interface RuntimeState {
  theme: string;
  /** The user's choice. */
  mode: ModePreference;
  /** What is applied: `mode`, or the system preference when `mode` is `system`. */
  resolvedMode: ThemeMode;
  /** Customization axes in effect (app defaults merged with the user's choices). */
  axes: AxisSelection;
}

export interface ThemeRuntime {
  getTheme(): string;
  setTheme(id: string): void;
  getMode(): ModePreference;
  getResolvedMode(): ThemeMode;
  setMode(mode: ModePreference): void;
  /** Switches the applied mode to the other one (explicit `light`/`dark` from then on). */
  toggleMode(): void;
  /** Axes in effect on `<html>`; an axis left out follows the theme. */
  getAxes(): AxisSelection;
  /** Picks a preset for one axis; `null` goes back to what the theme defines. Persisted. */
  setAxis<A extends AxisName>(axis: A, value: AxisValue<A> | null): void;
  /** Sets several axes at once (`null` or `undefined` values go back to the theme). */
  setAxes(selection: { [A in AxisName]?: AxisValue<A> | null }): void;
  /** Drops the user's axis choices: back to the app's `defaultAxes`, then the theme. */
  resetAxes(): void;
  /** Gives `element` its own theme; with no `mode` it follows the page's resolved mode. */
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void;
  removeScope(element: Element): void;
  subscribe(listener: (state: RuntimeState) => void): () => void;
  /** Stops following the system preference and drops listeners and scopes. Attributes stay. */
  destroy(): void;
}

const MODES: readonly string[] = ['light', 'dark', 'system'];
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Switches themes and modes by setting `data-tg-theme` / `data-tg-mode` (no reload, no generated
 * styles). Safe to create on the server: without a document it keeps state in memory only.
 */
export function createRuntime(options: RuntimeOptions): ThemeRuntime {
  const env = options.env ?? browserEnv();
  const storage = options.storage !== undefined ? options.storage : (env.storage ?? null);
  const keys = options.storageKeys ?? STORAGE_KEYS;
  const known = options.themes;
  const isTheme = (id: unknown): id is string =>
    typeof id === 'string' && (known ? known.includes(id) : THEME_ID_PATTERN.test(id));
  const isMode = (m: unknown): m is ModePreference => typeof m === 'string' && MODES.includes(m);

  const read = (key: string): string | null => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string) => {
    try {
      storage?.setItem(key, value);
    } catch {
      // Quota or blocked storage: the choice still applies for this page.
    }
  };

  if (!isTheme(options.defaultTheme))
    throw new Error(`Unknown default theme "${options.defaultTheme}".`);
  if (options.defaultMode !== undefined && !isMode(options.defaultMode))
    throw new Error(`Invalid mode "${String(options.defaultMode)}"; use light, dark or system.`);
  const axesKey = keys.axes ?? STORAGE_KEYS.axes;
  const defaultAxes = sanitizeAxes(options.defaultAxes ?? {});
  // The user's choices: a preset, or `null` for "the theme's own" even when the app has a default.
  let chosen: Partial<Record<AxisName, string | null>> = {};
  try {
    const raw = JSON.parse(read(axesKey) ?? '{}') as Record<string, unknown>;
    for (const axis of AXIS_NAMES) {
      const value = raw?.[axis];
      if (value === null || isAxisValue(axis, value)) chosen[axis] = value;
    }
  } catch {
    // Unreadable stored axes: start from the defaults.
  }
  const effective = (): AxisSelection => {
    const out: Record<string, string> = {};
    for (const axis of AXIS_NAMES) {
      const value = axis in chosen ? chosen[axis] : defaultAxes[axis];
      if (value) out[axis] = value;
    }
    return out as AxisSelection;
  };
  const storedTheme = read(keys.theme);
  const storedMode = read(keys.mode);
  let theme = isTheme(storedTheme) ? storedTheme : options.defaultTheme;
  let mode: ModePreference = isMode(storedMode) ? storedMode : (options.defaultMode ?? 'system');

  const media = env.matchMedia?.(DARK_QUERY);
  const resolve = (): ThemeMode => (mode === 'system' ? (media?.matches ? 'dark' : 'light') : mode);
  const root = env.document?.documentElement;
  const scopes = new Map<Element, { theme: string; mode?: ThemeMode }>();
  const listeners = new Set<(state: RuntimeState) => void>();
  const state = (): RuntimeState => ({ theme, mode, resolvedMode: resolve(), axes: effective() });

  const doc = env.document;
  const ensureAxesCss = () => {
    if (!doc || options.injectAxesCss === false || doc.getElementById(AXES_STYLE_ID)) return;
    const view = doc.defaultView;
    if (root && view?.getComputedStyle(root).getPropertyValue(AXES_SENTINEL).trim()) return;
    const style = doc.createElement('style');
    style.id = AXES_STYLE_ID;
    style.textContent = axesCss({ minify: true });
    doc.head.append(style);
  };
  const apply = () => {
    const resolved = resolve();
    root?.setAttribute(THEME_ATTRIBUTE, theme);
    root?.setAttribute(MODE_ATTRIBUTE, resolved);
    const axes = effective();
    for (const axis of AXIS_NAMES) {
      const value = axes[axis];
      if (value) root?.setAttribute(axisAttribute(axis), value);
      else root?.removeAttribute(axisAttribute(axis));
    }
    if (Object.keys(axes).length > 0) ensureAxesCss();
    for (const [el, scope] of scopes) el.setAttribute(MODE_ATTRIBUTE, scope.mode ?? resolved);
  };
  const changed = () => {
    apply();
    const s = state();
    for (const listener of listeners) listener(s);
  };
  const onSystemChange = () => {
    if (mode === 'system') changed();
  };
  media?.addEventListener('change', onSystemChange);
  apply();

  const assertTheme = (id: string) => {
    if (!isTheme(id)) {
      throw new Error(
        known ? `Unknown theme "${id}". Known: ${known.join(', ')}.` : `Invalid theme id "${id}".`,
      );
    }
  };

  const setMode = (next: ModePreference) => {
    if (!isMode(next))
      throw new Error(`Invalid mode "${String(next)}"; use light, dark or system.`);
    write(keys.mode, next);
    if (next === mode) return;
    mode = next;
    changed();
  };

  const setAxes: ThemeRuntime['setAxes'] = (selection) => {
    const next = { ...chosen };
    for (const [axis, value] of Object.entries(selection) as [AxisName, unknown][]) {
      if (!(AXIS_NAMES as string[]).includes(axis)) {
        throw new Error(`Unknown axis "${axis}". Known: ${AXIS_NAMES.join(', ')}.`);
      }
      if (value === null || value === undefined) {
        // Back to the theme: forget the choice, and mask an app default if there is one.
        if (defaultAxes[axis]) next[axis] = null;
        else delete next[axis];
      } else if (isAxisValue(axis, value)) next[axis] = value;
      else throw new Error(`Unknown ${axis} preset "${String(value)}".`);
    }
    const before = JSON.stringify(effective());
    chosen = next;
    write(axesKey, JSON.stringify(chosen));
    if (JSON.stringify(effective()) !== before) changed();
  };

  return {
    getAxes: effective,
    setAxis: (axis, value) => setAxes({ [axis]: value }),
    setAxes,
    resetAxes() {
      const before = JSON.stringify(effective());
      chosen = {};
      write(axesKey, '{}');
      if (JSON.stringify(effective()) !== before) changed();
    },
    getTheme: () => theme,
    setTheme(id) {
      assertTheme(id);
      write(keys.theme, id);
      if (id === theme) return;
      theme = id;
      changed();
    },
    getMode: () => mode,
    getResolvedMode: resolve,
    setMode,
    toggleMode: () => setMode(resolve() === 'dark' ? 'light' : 'dark'),
    applyScope(element, themeId, scopeMode) {
      assertTheme(themeId);
      const scope: { theme: string; mode?: ThemeMode } = { theme: themeId };
      if (scopeMode) scope.mode = scopeMode;
      scopes.set(element, scope);
      element.setAttribute(THEME_ATTRIBUTE, themeId);
      element.setAttribute(MODE_ATTRIBUTE, scopeMode ?? resolve());
    },
    removeScope(element) {
      scopes.delete(element);
      element.removeAttribute(THEME_ATTRIBUTE);
      element.removeAttribute(MODE_ATTRIBUTE);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      media?.removeEventListener('change', onSystemChange);
      listeners.clear();
      scopes.clear();
    },
  };
}
