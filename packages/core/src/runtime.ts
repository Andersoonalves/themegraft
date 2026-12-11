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
import { checkThemeCss } from './theme-css.js';
import type { ModePreference, ThemeMode } from './types.js';

export type { ModePreference, ThemeMode } from './types.js';
export type { RuntimeEnv, StorageLike } from './env.js';
export {
  AXES,
  AXIS_GROUPS,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  isAxisValue,
  sanitizeAxes,
  type AxisDefinition,
  type AxisGroup,
  type AxisName,
  type AxisSelection,
  type AxisValue,
} from './axes.js';
export { checkThemeCss, MAX_THEME_CSS_LENGTH } from './theme-css.js';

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

/** What `setState` takes; same fields as `RuntimeState` without `resolvedMode`. */
export interface StateInput {
  theme: string;
  mode: ModePreference;
  axes: AxisSelection;
}

/** `id` of the `<style>` holding a theme added with `registerTheme`. */
export const themeStyleId = (id: string): string => `tg-theme-${id}`;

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
  /** Drops every user choice: default theme, default mode, default axes. Persisted. */
  reset(): void;
  /** Gives `element` its own theme; with no `mode` it follows the page's resolved mode. */
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void;
  removeScope(element: Element): void;
  subscribe(listener: (state: RuntimeState) => void): () => void;
  /** True when `id` is a theme this runtime accepts (configured or registered). */
  hasTheme(id: string): boolean;
  /**
   * Sets theme, mode and axes in one change (one notification). `axes` replaces the whole
   * selection: an axis left out goes back to the theme. With `persist: false` nothing is stored
   * (a preview); `persist()` stores it later. Throws on an unknown theme, mode or preset.
   */
  setState(next: Partial<StateInput>, options?: { persist?: boolean }): void;
  /** Stores the current theme, mode and axes (ends a `persist: false` preview). */
  persist(): void;
  /**
   * Adds a theme at runtime (multi-tenant, ADR 0023): `css` must be `compileCss` output for
   * `id` (`checkThemeCss`); it goes in `<style id="tg-theme-<id>">` and `id` becomes known.
   */
  registerTheme(id: string, css: string): void;
  /** Fetches a compiled theme stylesheet, checks it and registers it. Resolves to its id. */
  loadThemeCss(url: string, init?: RequestInit): Promise<string>;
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
  const known = options.themes ? [...options.themes] : undefined;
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
  const readAxes = () => {
    const out: Partial<Record<AxisName, string | null>> = {};
    try {
      const raw = JSON.parse(read(axesKey) ?? '{}') as Record<string, unknown>;
      for (const axis of AXIS_NAMES) {
        const value = raw?.[axis];
        if (value === null || isAxisValue(axis, value)) out[axis] = value;
      }
    } catch {
      // Unreadable stored axes: start from the defaults.
    }
    return out;
  };
  let chosen = readAxes();
  const effective = (): AxisSelection => {
    const out: Record<string, string> = {};
    for (const axis of AXIS_NAMES) {
      const value = axis in chosen ? chosen[axis] : defaultAxes[axis];
      if (value) out[axis] = value;
    }
    return out as AxisSelection;
  };
  const storedTheme = () => {
    const id = read(keys.theme);
    return isTheme(id) ? id : options.defaultTheme;
  };
  const storedMode = (): ModePreference => {
    const m = read(keys.mode);
    return isMode(m) ? m : (options.defaultMode ?? 'system');
  };
  let theme = storedTheme();
  let mode = storedMode();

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
  // Another tab changed a stored choice: follow it. Only reads here, so tabs never ping-pong.
  const view = doc?.defaultView;
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && ![keys.theme, keys.mode, axesKey].includes(event.key)) return;
    const before = JSON.stringify(state());
    theme = storedTheme();
    mode = storedMode();
    chosen = readAxes();
    if (JSON.stringify(state()) !== before) changed();
  };
  if (storage) view?.addEventListener('storage', onStorage);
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

  const persist = () => {
    write(keys.theme, theme);
    write(keys.mode, mode);
    write(axesKey, JSON.stringify(chosen));
  };

  const setState: ThemeRuntime['setState'] = (next, opts = {}) => {
    if (next.theme !== undefined) assertTheme(next.theme);
    if (next.mode !== undefined && !isMode(next.mode))
      throw new Error(`Invalid mode "${String(next.mode)}"; use light, dark or system.`);
    let nextChosen = chosen;
    if (next.axes !== undefined) {
      const given = next.axes as Record<string, unknown>;
      nextChosen = {};
      for (const axis of AXIS_NAMES) {
        const value = given[axis];
        if (value === undefined || value === null) {
          if (defaultAxes[axis]) nextChosen[axis] = null;
        } else if (isAxisValue(axis, value)) nextChosen[axis] = value;
        else throw new Error(`Unknown ${axis} preset "${String(value)}".`);
      }
    }
    const before = JSON.stringify(state());
    if (next.theme !== undefined) theme = next.theme;
    if (next.mode !== undefined) mode = next.mode;
    chosen = nextChosen;
    if (opts.persist !== false) persist();
    if (JSON.stringify(state()) !== before) changed();
  };

  const registerTheme = (id: string, css: string) => {
    if (!THEME_ID_PATTERN.test(id)) throw new Error(`Invalid theme id "${id}".`);
    const cssId = checkThemeCss(css);
    if (cssId !== id) throw new Error(`The stylesheet is for theme "${cssId}", not "${id}".`);
    if (known && !known.includes(id)) known.push(id);
    if (!doc) return;
    let style = doc.getElementById(themeStyleId(id));
    if (!style) {
      style = doc.createElement('style');
      style.id = themeStyleId(id);
      doc.head.append(style);
    }
    // textContent: the CSS never goes through the HTML parser.
    style.textContent = css;
  };

  return {
    hasTheme: (id) => isTheme(id),
    setState,
    persist,
    registerTheme,
    async loadThemeCss(url, init) {
      const response = await fetch(url, init);
      if (!response.ok) throw new Error(`Could not load theme CSS (${response.status}).`);
      const css = await response.text();
      const id = checkThemeCss(css);
      registerTheme(id, css);
      return id;
    },
    getAxes: effective,
    setAxis: (axis, value) => setAxes({ [axis]: value }),
    setAxes,
    resetAxes() {
      const before = JSON.stringify(effective());
      chosen = {};
      write(axesKey, '{}');
      if (JSON.stringify(effective()) !== before) changed();
    },
    reset: () =>
      setState({
        theme: options.defaultTheme,
        mode: options.defaultMode ?? 'system',
        axes: defaultAxes,
      }),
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
      view?.removeEventListener('storage', onStorage);
      listeners.clear();
      scopes.clear();
    },
  };
}
