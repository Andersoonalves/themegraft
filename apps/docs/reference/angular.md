# `@themegraft/angular`

A thin adapter for Angular 20, 21 and 22 (built with Angular 22, partial compilation; the unit tests run against all three majors in CI). All theme logic stays in `@themegraft/core`; the adapter wraps the core runtime. Decisions are recorded in ADR 0014 in the repository.

## `provideThemeGraft(config)`

```ts
function provideThemeGraft(config: ThemeGraftConfig): EnvironmentProviders;

interface ThemeGraftConfig {
  themes: readonly string[]; // ids the app ships CSS for; setTheme rejects anything else
  defaultTheme: string; // must be in themes
  defaultMode?: ModePreference; // default 'system'
  storage?: StorageLike | null; // default localStorage in the browser; null = no persistence
  storageKeys?: { theme: string; mode: string }; // must match the snippet when customised
}
```

Registers the config (as `THEMEGRAFT_CONFIG`) and an app initializer that starts the runtime before the first render. Use the same options to generate the [anti-flash snippet](/guide/ssr-and-no-flash).

```ts
bootstrapApplication(App, {
  providers: [
    provideThemeGraft({
      themes: ['enterprise', 'midnight', 'minimal'],
      defaultTheme: 'minimal',
      defaultMode: 'system',
    }),
  ],
});
```

## `ThemeGraftService`

`@Injectable({ providedIn: 'root' })`. State comes from the core runtime through `subscribe`.

| Member                           | Type                                          |
| -------------------------------- | --------------------------------------------- |
| `themes`                         | `readonly string[]`                           |
| `theme`                          | `Signal<string>`: active page theme           |
| `mode`                           | `Signal<ModePreference>`: the choice          |
| `resolvedMode`                   | `Signal<ThemeMode>`: what is applied          |
| `setTheme(id)`                   | throws for ids not in `themes`                |
| `setMode(mode)`                  | `'light'`, `'dark'` or `'system'`             |
| `toggleMode()`                   | opposite of the applied mode                  |
| `applyScope(element, id, mode?)` | same as the core runtime                      |
| `removeScope(element)`           | same as the core runtime                      |
| `brandColor`                     | `Signal<string \| null>`: user's brand colour |
| `setBrandColor(color)`           | generates and applies the `custom` theme      |
| `pickerController()`             | what `<tg-theme-picker>` drives               |
| `axes`                           | `Signal<AxisSelection>`: customization axes   |
| `setAxis(axis, preset \| null)`  | one part, `null` = the theme's own (ADR 0021) |
| `setAxes(selection)`             | several axes at once                          |
| `resetAxes()`                    | back to `defaultAxes`, then the theme         |

```ts
export class ThemeSwitcher {
  protected readonly theme = inject(ThemeGraftService);
  // template: {{ theme.theme() }} / {{ theme.resolvedMode() }}
  //           <button (click)="theme.toggleMode()">Toggle</button>
}
```

On the server the service uses no document, storage or `matchMedia`: state lives in memory and starts at the defaults.

## `ThemeGraftScopeDirective` (`[tgScope]`)

Standalone directive. Inputs: `tgScope` (required theme id), `tgScopeMode` (optional fixed mode; without it the scope follows the page's applied mode) and `tgScopeAxes` (optional customization axes for this scope only, e.g. `{ density: 'compact' }`). Removes the scope on destroy.

```html
<section tgScope="enterprise">…</section>
<aside [tgScope]="previewId" tgScopeMode="dark">…</aside>
```

Add `ThemeGraftScopeDirective` to the component's `imports`.

## `ThemeGraftPickerComponent` (`<themegraft-theme-picker />`)

Standalone component that wraps the framework-free `<tg-theme-picker>` and drives it with `ThemeGraftService`: theme, light/dark/system and, when `'custom'` is in the configured `themes`, a brand colour, plus a "Customize" section with one choice per axis (`axes="density button nav"` limits it, `axes="none"` hides it). See [Let users personalize the theme](/guide/personalize) and [Customize parts](/guide/customize-parts).

## Also exported

`THEMEGRAFT_CONFIG` (injection token), `ThemeGraftConfig` (its `storageKeys` may also set `brand` and `axes`; `defaultAxes` and `injectAxesCss` as in the core runtime), and the types `ModePreference`, `ThemeMode`, `AxisName`, `AxisSelection` and `AxisValue` (re-exported from core).
