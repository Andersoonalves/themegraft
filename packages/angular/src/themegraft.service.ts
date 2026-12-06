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
import { THEMEGRAFT_CONFIG } from './config.js';

/**
 * Angular face of the core runtime: state as signals, switching delegated to core.
 * On the server the runtime has no document or storage, so nothing browser-only is touched.
 */
@Injectable({ providedIn: 'root' })
export class ThemeGraftService {
  private readonly config = inject(THEMEGRAFT_CONFIG);
  private readonly runtime = createRuntime(this.runtimeOptions());
  private readonly state = signal<RuntimeState>(this.snapshot());

  /** Theme ids available to the app. */
  readonly themes: readonly string[] = this.config.themes;
  /** Active page theme id. */
  readonly theme: Signal<string> = computed(() => this.state().theme);
  /** The user's choice: `light`, `dark` or `system`. */
  readonly mode: Signal<ModePreference> = computed(() => this.state().mode);
  /** What is applied now (`system` resolved through the OS preference). */
  readonly resolvedMode: Signal<ThemeMode> = computed(() => this.state().resolvedMode);

  constructor() {
    const unsubscribe = this.runtime.subscribe((s) => this.state.set(s));
    inject(DestroyRef).onDestroy(() => {
      unsubscribe();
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
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      // Server: in-memory state only; no document, storage (even a configured one) or matchMedia.
      options.env = {};
      options.storage = null;
    }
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
