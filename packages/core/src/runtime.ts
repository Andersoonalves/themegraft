import { MODE_ATTRIBUTE, STORAGE_KEYS, THEME_ATTRIBUTE, THEME_ID_PATTERN } from './constants.js';
import type { ModePreference, ThemeMode } from './types.js';

export type { ModePreference, ThemeMode } from './types.js';

/** Minimal storage interface; `localStorage`, `sessionStorage` or a cookie adapter fit. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Browser pieces the runtime may touch. Missing pieces turn the matching feature off. */
export interface RuntimeEnv {
  document?: Document;
  storage?: StorageLike | null;
  matchMedia?: (query: string) => MediaQueryList;
}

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
  /** Default: `{ theme: 'tg:theme', mode: 'tg:mode' }` (must match the anti-flash snippet). */
  storageKeys?: { theme: string; mode: string };
}

export interface RuntimeState {
  theme: string;
  /** The user's choice. */
  mode: ModePreference;
  /** What is applied: `mode`, or the system preference when `mode` is `system`. */
  resolvedMode: ThemeMode;
}

export interface ThemeRuntime {
  getTheme(): string;
  setTheme(id: string): void;
  getMode(): ModePreference;
  getResolvedMode(): ThemeMode;
  setMode(mode: ModePreference): void;
  /** Switches the applied mode to the other one (explicit `light`/`dark` from then on). */
  toggleMode(): void;
  /** Gives `element` its own theme; with no `mode` it follows the page's resolved mode. */
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void;
  removeScope(element: Element): void;
  subscribe(listener: (state: RuntimeState) => void): () => void;
  /** Stops following the system preference and drops listeners and scopes. Attributes stay. */
  destroy(): void;
}

const MODES: readonly string[] = ['light', 'dark', 'system'];
const DARK_QUERY = '(prefers-color-scheme: dark)';

function browserEnv(): RuntimeEnv {
  const g = globalThis as Partial<Window & typeof globalThis>;
  if (typeof g.document === 'undefined') return {};
  let storage: StorageLike | null = null;
  try {
    storage = g.localStorage ?? null;
  } catch {
    // Storage can throw when blocked (privacy settings, sandboxed iframes).
  }
  const env: RuntimeEnv = { document: g.document, storage };
  if (typeof g.matchMedia === 'function') env.matchMedia = g.matchMedia.bind(g);
  return env;
}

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
  const storedTheme = read(keys.theme);
  const storedMode = read(keys.mode);
  let theme = isTheme(storedTheme) ? storedTheme : options.defaultTheme;
  let mode: ModePreference = isMode(storedMode) ? storedMode : (options.defaultMode ?? 'system');

  const media = env.matchMedia?.(DARK_QUERY);
  const resolve = (): ThemeMode => (mode === 'system' ? (media?.matches ? 'dark' : 'light') : mode);
  const root = env.document?.documentElement;
  const scopes = new Map<Element, { theme: string; mode?: ThemeMode }>();
  const listeners = new Set<(state: RuntimeState) => void>();
  const state = (): RuntimeState => ({ theme, mode, resolvedMode: resolve() });

  const apply = () => {
    const resolved = resolve();
    root?.setAttribute(THEME_ATTRIBUTE, theme);
    root?.setAttribute(MODE_ATTRIBUTE, resolved);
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

  return {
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
