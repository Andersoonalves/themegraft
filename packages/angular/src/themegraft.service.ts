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
  type ModePreference,
  type RuntimeOptions,
  type RuntimeState,
  type ThemeMode,
} from '@themegraft/core/runtime';
import {
  createPersonalizer,
  pickerController,
  type PersonalizerOptions,
  type ThemePickerController,
} from '@themegraft/core/personalize';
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
  private readonly state = signal<RuntimeState>(this.snapshot());
  private readonly color = signal<string | null>(this.personalizer.getColor());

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

  constructor() {
    const unsubscribe = this.runtime.subscribe((s) => this.state.set(s));
    const unsubscribeColor = this.personalizer.subscribe((c) => this.color.set(c));
    inject(DestroyRef).onDestroy(() => {
      unsubscribe();
      unsubscribeColor();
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

  /**
   * Generates a theme from `color`, applies it as the `custom` theme and remembers it.
   * `custom` must be in the configured `themes`.
   */
  setBrandColor(color: string): void {
    this.personalizer.setColor(color);
  }

  /** What `<tg-theme-picker>` drives (used by `ThemeGraftPickerComponent`). */
  pickerController(): ThemePickerController {
    return pickerController(this.runtime, this.personalizer, this.themes);
  }

  /** Gives `element` its own theme (used by `tgScope`). */
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void {
    this.runtime.applyScope(element, themeId, mode);
  }

  removeScope(element: Element): void {
    this.runtime.removeScope(element);
  }

  private runtimeOptions(): RuntimeOptions {
    const { themes, defaultTheme, defaultMode, storage, storageKeys } = this.config;
    const options: RuntimeOptions = { themes, defaultTheme };
    if (defaultMode) options.defaultMode = defaultMode;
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
    return options;
  }

  private snapshot(): RuntimeState {
    return {
      theme: this.runtime.getTheme(),
      mode: this.runtime.getMode(),
      resolvedMode: this.runtime.getResolvedMode(),
    };
  }
}
