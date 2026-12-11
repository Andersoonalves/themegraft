import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  createRuntime,
  type AxisName,
  type AxisSelection,
  type AxisValue,
  type ModePreference,
  type RuntimeOptions,
  type RuntimeState,
  type ThemeMode,
} from '@themegraft/core/runtime';
import {
  createPersonalizer,
  pickerController,
  type BrandOptions,
  type PersonalizerOptions,
  type ColorOptions,
  type ThemePickerController,
} from '@themegraft/core/personalize';
import {
  createSettings,
  type ApplyOptions,
  type SettingsController,
  type SettingsOptions,
  type SettingsPreset,
  type ThemeSettings,
} from '@themegraft/core/settings';
import { THEMEGRAFT_CONFIG } from './config';

/**
 * Angular face of the core runtime: state as signals, switching delegated to core.
 * On the server the runtime has no document or storage, so nothing browser-only is touched.
 */
@Injectable({ providedIn: 'root' })
export class ThemeGraftService {
  private readonly config = inject(THEMEGRAFT_CONFIG);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly runtime = createRuntime(this.runtimeOptions());
  private readonly personalizer = createPersonalizer(this.runtime, this.personalizerOptions());
  private readonly settings = createSettings(
    this.runtime,
    this.personalizer,
    this.settingsOptions(),
  );
  private readonly state = signal<RuntimeState>(this.runtimeState());
  private readonly color = signal<string | null>(this.personalizer.getColor());
  private readonly nav = signal<string | null>(this.personalizer.getNavColor());
  private readonly options = signal<BrandOptions>(this.personalizer.getColorOptions());
  private readonly history = signal(this.historyState());

  /** Theme ids available to the app. */
  readonly themes: readonly string[] = this.config.themes;
  /** Active page theme id. */
  readonly theme: Signal<string> = computed(() => this.state().theme);
  /** The user's choice: `light`, `dark` or `system`. */
  readonly mode: Signal<ModePreference> = computed(() => this.state().mode);
  /** What is applied now (`system` resolved through the OS preference). */
  readonly resolvedMode: Signal<ThemeMode> = computed(() => this.state().resolvedMode);
  /** The end user's brand colour (`#rrggbb`), or `null` before they pick one (ADR 0018). */
  readonly brandColor: Signal<string | null> = this.color.asReadonly();
  /** Customization axes in effect (ADR 0021); an axis left out follows the theme. */
  readonly axes: Signal<AxisSelection> = computed(() => this.state().axes);
  /** Custom sidebar colour (`nav: custom`, ADR 0024), or `null`. */
  readonly navColor: Signal<string | null> = this.nav.asReadonly();
  /** How the brand colour becomes a theme: neutral, contrast, variant, saturation (ADR 0025). */
  readonly brandOptions: Signal<BrandOptions> = this.options.asReadonly();
  /** True when `undo()` has a step to go back to (ADR 0023). */
  readonly canUndo: Signal<boolean> = computed(() => this.history().canUndo);
  readonly canRedo: Signal<boolean> = computed(() => this.history().canRedo);
  /** True while a `persist: false` preview is shown. */
  readonly previewing: Signal<boolean> = computed(() => this.history().previewing);
  /** The user's saved looks. */
  readonly presets: Signal<readonly SettingsPreset[]> = computed(() => this.history().presets);

  constructor() {
    const unsubscribe = this.runtime.subscribe((s) => this.state.set(s));
    const unsubscribeColor = this.personalizer.subscribe((c) => {
      this.color.set(c);
      this.nav.set(this.personalizer.getNavColor());
      this.options.set(this.personalizer.getColorOptions());
    });
    const unsubscribeSettings = this.settings.subscribe(() =>
      this.history.set(this.historyState()),
    );
    inject(DestroyRef).onDestroy(() => {
      unsubscribe();
      unsubscribeColor();
      unsubscribeSettings();
      this.settings.destroy();
      this.personalizer.destroy();
      this.runtime.destroy();
    });
  }

  setTheme(id: string): void {
    this.runtime.setTheme(id);
  }

  setMode(mode: ModePreference): void {
    this.runtime.setMode(mode);
  }

  toggleMode(): void {
    this.runtime.toggleMode();
  }

  /** Picks a preset for one part (`density`, `button`, `nav`…); `null` goes back to the theme. */
  setAxis<A extends AxisName>(axis: A, value: AxisValue<A> | null): void {
    this.runtime.setAxis(axis, value);
  }

  /** Sets several axes at once; `null` values go back to the theme. */
  setAxes(selection: { [A in AxisName]?: AxisValue<A> | null }): void {
    this.runtime.setAxes(selection);
  }

  /** Drops the user's axis choices (back to `defaultAxes`, then the theme). */
  resetAxes(): void {
    this.runtime.resetAxes();
  }

  /**
   * Generates a theme from `color`, applies it as the `custom` theme and remembers it.
   * `custom` must be in the configured `themes`.
   */
  setBrandColor(color: string): void {
    this.personalizer.setColor(color);
  }

  /** Custom sidebar colour; `null` puts the sidebar back to the theme. */
  setNavColor(color: string | null, options?: ColorOptions): void {
    this.personalizer.setNavColor(color, options);
  }

  /** Brand options (stored with the colour); regenerates the custom theme. Throws when invalid. */
  setBrandOptions(options: BrandOptions): void {
    this.personalizer.setColorOptions(options);
  }

  /** The whole look (theme, mode, axes, colours), to `restore` later. */
  snapshot(): ThemeSettings {
    return this.settings.snapshot();
  }

  /** Puts back a snapshot (cancels a preview). */
  restore(snapshot: Partial<ThemeSettings>, options?: ApplyOptions): void {
    this.settings.restore(snapshot, options);
  }

  /** Applies several settings in one change; `{ persist: false }` previews them. */
  apply(settings: Partial<ThemeSettings>, options?: ApplyOptions): void {
    this.settings.apply(settings, options);
  }

  /** Stores what a preview shows. */
  commit(): void {
    this.settings.commit();
  }

  /** Ends a preview, putting the stored look back. */
  discard(): void {
    this.settings.discard();
  }

  /** Back to the app's defaults (theme, mode, axes, sidebar colour, brand options); undoable. */
  reset(): void {
    this.settings.reset();
  }

  undo(): boolean {
    return this.settings.undo();
  }

  redo(): boolean {
    return this.settings.redo();
  }

  /** The current look as a shareable `tg1.…` code. */
  exportSettings(): string {
    return this.settings.exportSettings();
  }

  /** Applies a shared code (validated); `false` when it is not one. */
  importSettings(code: string, options?: ApplyOptions): boolean {
    return this.settings.importSettings(code, options);
  }

  /** Saves the current look under `name`; `false` when storage is full or the limit is hit. */
  savePreset(name: string): boolean {
    return this.settings.savePreset(name);
  }

  applyPreset(name: string, options?: ApplyOptions): boolean {
    return this.settings.applyPreset(name, options);
  }

  deletePreset(name: string): boolean {
    return this.settings.deletePreset(name);
  }

  /** Adds a tenant theme from compiled CSS (checked with `checkThemeCss`). */
  registerTheme(id: string, css: string): void {
    this.runtime.registerTheme(id, css);
  }

  /** Fetches, checks and registers a compiled theme stylesheet; resolves to its id. */
  loadThemeCss(url: string, init?: RequestInit): Promise<string> {
    return this.runtime.loadThemeCss(url, init);
  }

  /** The core settings controller, for anything not wrapped here (e.g. `subscribe`). */
  settingsController(): SettingsController {
    return this.settings;
  }

  /** What `<tg-theme-picker>` drives (used by `ThemeGraftPickerComponent`). */
  pickerController(): ThemePickerController {
    return pickerController(this.runtime, this.personalizer, this.themes, this.settings);
  }

  /** Gives `element` its own theme (used by `tgScope`). */
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void {
    this.runtime.applyScope(element, themeId, mode);
  }

  removeScope(element: Element): void {
    this.runtime.removeScope(element);
  }

  private runtimeOptions(): RuntimeOptions {
    const { themes, defaultTheme, defaultMode, storage, storageKeys, defaultAxes, injectAxesCss } =
      this.config;
    const options: RuntimeOptions = { themes, defaultTheme };
    if (defaultMode) options.defaultMode = defaultMode;
    if (defaultAxes) options.defaultAxes = defaultAxes;
    if (injectAxesCss !== undefined) options.injectAxesCss = injectAxesCss;
    if (storage !== undefined) options.storage = storage;
    if (storageKeys) options.storageKeys = storageKeys;
    if (!this.browser) {
      // Server: in-memory state only; no document, storage (even a configured one) or matchMedia.
      options.env = {};
      options.storage = null;
    }
    return options;
  }

  private personalizerOptions(): PersonalizerOptions {
    const { storage, storageKeys } = this.config;
    // Server: nothing to inject into and nothing to persist.
    if (!this.browser) return { env: {}, storage: null };
    const options: PersonalizerOptions = {};
    if (storage !== undefined) options.storage = storage;
    if (storageKeys?.brand) options.storageKey = storageKeys.brand;
    if (storageKeys?.nav) options.navStorageKey = storageKeys.nav;
    return options;
  }

  private settingsOptions(): SettingsOptions {
    const { storage, storageKeys, initialState, urlParam, historyLimit } = this.config;
    const options: SettingsOptions = {};
    if (initialState !== undefined) options.initialState = initialState;
    if (historyLimit !== undefined) options.historyLimit = historyLimit;
    if (storageKeys?.presets) options.presetsKey = storageKeys.presets;
    // Server: in memory only, and no URL to read.
    if (!this.browser) return { ...options, env: {}, storage: null };
    if (storage !== undefined) options.storage = storage;
    if (urlParam) options.urlParam = urlParam;
    return options;
  }

  private historyState() {
    return {
      canUndo: this.settings.canUndo(),
      canRedo: this.settings.canRedo(),
      previewing: this.settings.isPreviewing(),
      presets: this.settings.listPresets(),
    };
  }

  private runtimeState(): RuntimeState {
    return {
      theme: this.runtime.getTheme(),
      mode: this.runtime.getMode(),
      resolvedMode: this.runtime.getResolvedMode(),
      axes: this.runtime.getAxes(),
    };
  }
}
