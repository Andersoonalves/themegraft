// The end user's whole look as one value (ADR 0023): share it as a code or a link, preview it,
// undo it, save it under a name, hydrate it from a server. Safe to import on a server.
import { isAxisValue, sanitizeAxes, type AxisSelection } from './axes.js';
import { MAX_SETTINGS_CODE_LENGTH, SETTINGS_CODE_PREFIX, STORAGE_KEYS } from './constants.js';
import { browserEnv, type RuntimeEnv, type StorageLike } from './env.js';
import {
  normalizeColor,
  sanitizeBrandOptions,
  type BrandOptions,
  type Personalizer,
} from './personalize.js';
import type { ThemeRuntime } from './runtime.js';
import type { ModePreference } from './types.js';

export { MAX_SETTINGS_CODE_LENGTH, SETTINGS_CODE_PREFIX } from './constants.js';

/** Everything the end user can personalize. */
export interface ThemeSettings {
  theme: string;
  mode: ModePreference;
  /** Axes in effect; an axis left out follows the theme. */
  axes: AxisSelection;
  /** Brand colour of the generated `custom` theme (`#rrggbb`), or `null`. */
  brand: string | null;
  /** Custom sidebar colour (`nav: custom`, ADR 0024), or `null`. */
  navColor: string | null;
  /** How the brand colour becomes a theme (ADR 0025); `{}` is the defaults. */
  brandOptions: BrandOptions;
}

/** Default key of the saved looks. */
export const PRESETS_STORAGE_KEY = STORAGE_KEYS.presets;

const MODES: readonly string[] = ['light', 'dark', 'system'];

const toBase64Url = (text: string): string => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (body: string): string => {
  const binary = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
};

/** `tg1.<base64url JSON>`: URL-safe, no padding. Only the fields given are written. */
export function encodeSettings(settings: Partial<ThemeSettings>): string {
  const { theme, mode, axes, brand, navColor, brandOptions } = settings;
  return (
    SETTINGS_CODE_PREFIX +
    toBase64Url(JSON.stringify({ theme, mode, axes, brand, navColor, brandOptions }))
  );
}

export interface DecodeOptions {
  /** Theme ids accepted: the app's list, or a test such as `runtime.hasTheme`. */
  themes: readonly string[] | ((id: string) => boolean);
}

/**
 * Reads a settings code from an untrusted source (a link, a paste, storage, a server). Keeps only
 * fields that pass validation: a listed theme, a known mode, known axis presets, colours parsed
 * and rewritten as `#rrggbb`. Nothing else in the code is used (no CSS, no unknown keys).
 * `null` when the code is not a settings code at all.
 */
export function decodeSettings(
  code: unknown,
  options: DecodeOptions,
): Partial<ThemeSettings> | null {
  if (
    typeof code !== 'string' ||
    code.length > MAX_SETTINGS_CODE_LENGTH ||
    !code.startsWith(SETTINGS_CODE_PREFIX)
  ) {
    return null;
  }
  const body = code.slice(SETTINGS_CODE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]*$/.test(body)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64Url(body));
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const isTheme =
    typeof options.themes === 'function'
      ? options.themes
      : (id: string) => (options.themes as readonly string[]).includes(id);
  const out: Partial<ThemeSettings> = {};
  if (typeof input.theme === 'string' && isTheme(input.theme)) out.theme = input.theme;
  if (typeof input.mode === 'string' && MODES.includes(input.mode)) {
    out.mode = input.mode as ModePreference;
  }
  if (typeof input.axes === 'object' && input.axes !== null) out.axes = sanitizeAxes(input.axes);
  if (typeof input.brandOptions === 'object' && input.brandOptions !== null)
    out.brandOptions = sanitizeBrandOptions(input.brandOptions);
  for (const field of ['brand', 'navColor'] as const) {
    if (input[field] === null) out[field] = null;
    else {
      const color = normalizeColor(input[field]);
      if (color) out[field] = color;
    }
  }
  return out;
}

export interface ApplyOptions {
  /** Default `true`. `false` applies for this page only: a preview to `commit()` or `restore()`. */
  persist?: boolean;
}

export interface SettingsOptions {
  /** Default: the browser globals when they exist, else nothing (server: in memory only). */
  env?: RuntimeEnv;
  /** Where saved looks live. Overrides `env.storage`; `null` keeps them in memory. */
  storage?: StorageLike | null;
  /** Default `tg:presets`. */
  presetsKey?: string;
  /** Undo steps kept. Default 50; 0 turns history off. */
  historyLimit?: number;
  /** Saved looks allowed. Default 30. */
  maxPresets?: number;
  /**
   * Reads a settings code from this query parameter on start (`?tg=tg1.…`) and previews it
   * (`persist: false`): `commit()` keeps it. Off by default. Use the same name in the
   * anti-flash snippet's `urlParam`.
   */
  urlParam?: string;
  /**
   * The user's settings from your server (cross-device sync): applied and stored on start,
   * before the URL. A settings code or an object; untrusted values are dropped either way.
   */
  initialState?: Partial<ThemeSettings> | string;
}

export interface SettingsPreset {
  name: string;
  settings: Partial<ThemeSettings>;
}

export interface SettingsController {
  /** The current settings (a copy: pass it to `restore` later). */
  snapshot(): ThemeSettings;
  /** Puts back a snapshot. Same options as `apply`. */
  restore(snapshot: Partial<ThemeSettings>, options?: ApplyOptions): void;
  /** Applies some settings in one change. Throws on an unknown theme, mode, preset or colour. */
  apply(settings: Partial<ThemeSettings>, options?: ApplyOptions): void;
  /** Stores what is shown (ends a preview). */
  commit(): void;
  /** Puts back the stored settings and ends a preview (the opposite of `commit`). */
  discard(): void;
  /** True while a `persist: false` change is shown and not committed or restored. */
  isPreviewing(): boolean;
  /**
   * Back to the app's defaults: default theme, mode and axes, no sidebar colour, default brand
   * options (the brand colour itself is kept). One undo step.
   */
  reset(): void;
  /** The current settings as a shareable code. */
  exportSettings(): string;
  /** Applies a code (untrusted input is validated). `false` when it is not a settings code. */
  importSettings(code: string, options?: ApplyOptions): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  /**
   * Saves the current settings under `name` (replacing one of the same name). `false` when the
   * storage is full or `maxPresets` is reached: nothing changes then.
   */
  savePreset(name: string): boolean;
  listPresets(): SettingsPreset[];
  /** `false` when there is no valid preset of that name. */
  applyPreset(name: string, options?: ApplyOptions): boolean;
  deletePreset(name: string): boolean;
  /** Called once per change (several calls in one task count as one), after history updates. */
  subscribe(listener: (settings: ThemeSettings) => void): () => void;
  destroy(): void;
}

const presetName = (name: unknown): string => {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed.length > 60) throw new TypeError('A preset name has 1 to 60 characters.');
  return trimmed;
};

/**
 * Joins a runtime and (optionally) a personalizer into one settings controller: share codes,
 * preview and cancel, undo/redo, saved looks, server hydration and `?tg=` links.
 */
export function createSettings(
  runtime: ThemeRuntime,
  personalizer?: Personalizer | null,
  options: SettingsOptions = {},
): SettingsController {
  const env = options.env ?? browserEnv();
  const storage = options.storage !== undefined ? options.storage : (env.storage ?? null);
  const presetsKey = options.presetsKey ?? PRESETS_STORAGE_KEY;
  const limit = Math.max(0, options.historyLimit ?? 50);
  const maxPresets = options.maxPresets ?? 30;
  const listeners = new Set<(settings: ThemeSettings) => void>();
  const decode = (code: unknown) => decodeSettings(code, { themes: runtime.hasTheme });

  const snapshot = (): ThemeSettings => ({
    theme: runtime.getTheme(),
    mode: runtime.getMode(),
    axes: { ...runtime.getAxes() },
    brand: personalizer?.getColor() ?? null,
    navColor: personalizer?.getNavColor() ?? null,
    brandOptions: personalizer?.getColorOptions() ?? {},
  });
  const same = (a: ThemeSettings, b: ThemeSettings) => JSON.stringify(a) === JSON.stringify(b);

  let committed = snapshot();
  let previewing = false;
  let undoStack: ThemeSettings[] = [];
  let redoStack: ThemeSettings[] = [];
  let scheduled = false;

  // Coalesces the runtime's and the personalizer's notifications of one change into one step.
  const flush = () => {
    scheduled = false;
    const current = snapshot();
    if (!previewing && !same(current, committed)) {
      if (limit > 0) undoStack = [...undoStack, committed].slice(-limit);
      redoStack = [];
      committed = current;
    }
    for (const listener of listeners) listener(current);
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  };
  const offs = [runtime.subscribe(schedule), personalizer?.subscribe(schedule)];

  const persistAll = () => {
    runtime.persist();
    personalizer?.persist();
  };

  const apply: SettingsController['apply'] = (next, opts = {}) => {
    // Validate everything first, so a bad field changes nothing.
    if (next.theme !== undefined && !runtime.hasTheme(next.theme))
      throw new Error(`Unknown theme "${next.theme}".`);
    if (next.mode !== undefined && !MODES.includes(next.mode))
      throw new Error(`Invalid mode "${String(next.mode)}"; use light, dark or system.`);
    for (const [axis, value] of Object.entries(next.axes ?? {})) {
      if (value != null && !isAxisValue(axis as never, value))
        throw new Error(`Unknown ${axis} preset "${String(value)}".`);
    }
    const colors: Partial<Record<'brand' | 'navColor', string | null>> = {};
    for (const field of ['brand', 'navColor'] as const) {
      const value = next[field];
      if (value === null) colors[field] = null;
      else if (value !== undefined)
        colors[field] = normalizeColor(value) ?? fail(`"${value}" is not a colour.`);
    }
    let brandOptions: BrandOptions | undefined;
    if (next.brandOptions !== undefined) {
      brandOptions = sanitizeBrandOptions(next.brandOptions);
      const given = Object.values(next.brandOptions).filter((v) => v !== undefined);
      if (Object.keys(brandOptions).length !== given.length)
        throw new TypeError('Invalid brand options.');
    }
    const persist = opts.persist !== false;
    previewing = !persist;
    if (personalizer) {
      const quiet = { persist: false, activate: false };
      if (
        brandOptions &&
        JSON.stringify(brandOptions) !== JSON.stringify(personalizer.getColorOptions())
      )
        personalizer.setColorOptions(brandOptions, quiet);
      // The brand theme's CSS goes in before the runtime switches to it.
      if (colors.brand && colors.brand !== personalizer.getColor())
        personalizer.setColor(colors.brand, quiet);
      if (colors.navColor !== undefined && colors.navColor !== personalizer.getNavColor())
        personalizer.setNavColor(colors.navColor, quiet);
    }
    const state: Parameters<ThemeRuntime['setState']>[0] = {};
    if (next.theme !== undefined) state.theme = next.theme;
    if (next.mode !== undefined) state.mode = next.mode;
    if (next.axes !== undefined) state.axes = next.axes;
    runtime.setState(state, { persist: false });
    if (persist) persistAll();
    schedule();
  };

  const step = (from: ThemeSettings[], to: ThemeSettings[]): boolean => {
    const target = from.pop();
    if (!target) return false;
    to.push(committed);
    apply(target);
    // What is shown now (a `null` brand leaves the colour as it is): not a new step.
    committed = snapshot();
    return true;
  };

  let memory: Record<string, string> = {};
  const readPresets = (): Record<string, string> => {
    try {
      const raw = JSON.parse(storage?.getItem(presetsKey) ?? 'null') as unknown;
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return memory;
      const out: Record<string, string> = {};
      for (const [name, code] of Object.entries(raw))
        if (typeof code === 'string') out[name] = code;
      return out;
    } catch {
      return memory;
    }
  };
  const writePresets = (next: Record<string, string>): boolean => {
    if (!storage) {
      memory = next;
    } else {
      try {
        storage.setItem(presetsKey, JSON.stringify(next));
      } catch {
        return false; // Quota exceeded or storage blocked: keep what was there.
      }
    }
    schedule();
    return true;
  };

  const view = env.document?.defaultView;
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === presetsKey) schedule();
  };
  if (storage) view?.addEventListener('storage', onStorage);

  // A shared link is read once: after keep or discard, a reload must not preview it again.
  const dropUrlParam = () => {
    const loc = env.document?.location;
    const history = env.document?.defaultView?.history;
    if (!options.urlParam || !loc || !history) return;
    try {
      const url = new URL(loc.href);
      if (!url.searchParams.has(options.urlParam)) return;
      url.searchParams.delete(options.urlParam);
      history.replaceState(history.state, '', url.href);
    } catch {
      // Sandboxed or opaque origin: the link stays, nothing else changes.
    }
  };

  const controller: SettingsController = {
    snapshot,
    restore: (s, opts) => apply(s, opts),
    apply,
    commit() {
      previewing = false;
      persistAll();
      dropUrlParam();
      schedule();
    },
    discard() {
      if (previewing) apply(committed);
      previewing = false;
      dropUrlParam();
      schedule();
    },
    reset() {
      personalizer?.setNavColor(null, { activate: false });
      personalizer?.setColorOptions({});
      runtime.reset();
      schedule();
    },
    isPreviewing: () => previewing,
    exportSettings: () => encodeSettings(snapshot()),
    importSettings(code, opts) {
      const settings = decode(code);
      if (!settings) return false;
      apply(settings, opts);
      return true;
    },
    undo: () => step(undoStack, redoStack),
    redo: () => step(redoStack, undoStack),
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    savePreset(name) {
      const key = presetName(name);
      const presets = readPresets();
      if (!(key in presets) && Object.keys(presets).length >= maxPresets) return false;
      return writePresets({ ...presets, [key]: encodeSettings(snapshot()) });
    },
    listPresets() {
      const out: SettingsPreset[] = [];
      for (const [name, code] of Object.entries(readPresets())) {
        const settings = decode(code);
        if (settings) out.push({ name, settings });
      }
      return out;
    },
    applyPreset(name, opts) {
      const code = readPresets()[presetName(name)];
      return code !== undefined && controller.importSettings(code, opts);
    },
    deletePreset(name) {
      const key = presetName(name);
      const presets = readPresets();
      if (!(key in presets)) return false;
      delete presets[key];
      return writePresets(presets);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      for (const off of offs) off?.();
      view?.removeEventListener('storage', onStorage);
      listeners.clear();
    },
  };

  // Server state first (stored as the user's own), then a shared link on top (a preview).
  const initial =
    typeof options.initialState === 'string'
      ? decode(options.initialState)
      : options.initialState && decode(encodeSettings(options.initialState));
  if (initial) apply(initial);
  committed = snapshot();
  if (options.urlParam && env.document) {
    try {
      const code = new URLSearchParams(env.document.location.search).get(options.urlParam);
      if (code) controller.importSettings(code, { persist: false });
    } catch {
      // A link that does not apply leaves the stored settings in place.
    }
  }
  return controller;
}

function fail(message: string): never {
  throw new TypeError(message);
}
