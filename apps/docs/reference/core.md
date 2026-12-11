# `@themegraft/core`

ESM only, `sideEffects: false`. Three entry points plus the JSON Schema:

| Import                         | Contents                                                     | Browser globals                                  |
| ------------------------------ | ------------------------------------------------------------ | ------------------------------------------------ |
| `@themegraft/core`             | validate, resolve, compile, constants, types                 | never touched                                    |
| `@themegraft/core/runtime`     | `createRuntime` and its types                                | only through an injected or detected environment |
| `@themegraft/core/snippet`     | `antiFlashSnippet`                                           | none (returns a string)                          |
| `@themegraft/core/personalize` | `themeFromColor`, `createPersonalizer`, `pickerController`   | only through an injected or detected environment |
| `@themegraft/core/picker`      | defines `<tg-theme-picker>` (`ThemePickerElement`)           | browser only; a no-op on servers                 |
| `@themegraft/core/color`       | colour toolkit: `parseColor`, `contrastRatio`, OKLCH helpers | never touched                                    |
| `@themegraft/core/schema.json` | JSON Schema of a theme file                                  | —                                                |

The main entry depends on Zod; `runtime` and `snippet` have no dependencies.

## `validateTheme(input, options?)`

```ts
function validateTheme(input: unknown, options?: ValidateOptions): ValidationResult;

interface ValidateOptions {
  strict?: boolean; // missing required tokens become errors (contract level 1)
  themes?: readonly unknown[]; // base themes that `extends` may name, matched by id
  overrides?: TokenOverrides; // checked like resolveTheme's overrides
}

type ValidationResult =
  | { ok: true; theme: ThemeDocument; warnings: ThemeIssue[] }
  | { ok: false; errors: ThemeIssue[]; warnings: ThemeIssue[] };

interface ThemeIssue {
  code: IssueCode; // see Theme format → Validation errors
  path: string; // e.g. "color.primary" or "$extensions.dev.themegraft.id"
  message: string;
}
```

Never throws. Checks metadata, names, types, values, aliases, cycles, `extends`, modes, overrides and required tokens.

## `resolveTheme(theme, options?)`

```ts
function resolveTheme(theme: unknown, options?: ResolveOptions): ResolvedTheme;

interface ResolveOptions {
  themes?: readonly unknown[];
  overrides?: TokenOverrides; // { 'color.primary': '#f00' } or { 'color.background': { dark: '#000' } }
}

interface ResolvedTheme {
  id: string;
  meta: ThemeMeta;
  modes: ThemeMode[];
  defaultMode: ThemeMode;
  tokens: ResolvedToken[]; // in source order, bases first
}

interface ResolvedToken {
  path: string;
  type: TokenType;
  values: Partial<Record<ThemeMode, unknown>>; // concrete DTCG value per declared mode
  description?: string;
  deprecated?: boolean | string;
}
```

Composes (`extends`, own tokens, overrides) and resolves aliases. Throws `ThemeGraftError` when the theme is invalid; its `issues` are the same as `validateTheme`'s errors. `ResolvedTheme` is the documented intermediate shape: other outputs can be built from it.

## `compileCss(resolved, options?)`

```ts
function compileCss(theme: ResolvedTheme, options?: { minify?: boolean }): string;
```

One block with every variable for the default mode, then one block per other mode with only the differences. Deterministic: the same input gives the same CSS.

## Helpers

```ts
cssVarName('color.surfaceForeground'); // '--tg-color-surface-foreground'
cssVariables(resolved, 'dark'); // { '--tg-color-background': '#0b0f19', … } (default: defaultMode)
serializeValue('fontFamily', ['Inter', 'JetBrains Mono']); // 'Inter, "JetBrains Mono"'
```

`cssVariables` throws if two token paths map to the same variable name.

## Authoring

Build and change themes so they stay valid and readable. The MCP tools and the CLI use these; see [Create themes with AI](/guide/ai-authoring).

```ts
import { OFFICIAL_THEMES } from '@themegraft/core/themes';
const themes = Object.values(OFFICIAL_THEMES);

const doc = createTheme(
  { id: 'reader', name: 'Reader', extends: ['grove'], tokens: { 'color.primary': '#2a9d8f' } },
  { themes },
);
const result = authorTheme(doc, { themes }); // { theme, ok, complete, accessible, errors, warnings, contrast, fixes, resolved }
const next = patchTheme(
  result.theme,
  { 'color.background': { dark: '#14171a' }, 'shadow.lg': null },
  { themes },
);
```

- `createTheme(input, options?)`: a theme from metadata (`id`, `name`, optional `modes`, `defaultMode`, `extends`, `description`…) and a token map.
- `patchTheme(theme, tokens, options?)`: a copy with a token map applied. Keys are dot paths; a value is a literal or alias (every mode), `{ light?, dark? }` (those modes), a DTCG token with `$value` (replaces it) or `null` (removes a token the theme defines). New tokens get a `$type` inferred from the value. Throws `ThemeGraftError` for a path that is not a token path.
- `authorTheme(theme, options?)`: validates and, unless `fixContrast: false`, moves the foreground of every failing contrast pair until it passes (`fixes` lists each change). Never throws.
- `checkContrast(resolved)`: every `CONTRAST_PAIRS` entry in every mode, with `ratio` and `pass`.
- `standaloneTheme(resolved, meta?)`: a document with no `extends` and no aliases.
- `diffThemes(a, b)`: `{ added, removed, changed: { path, mode?, from, to }[], unchanged }`.
- `@themegraft/core/themes` exports `OFFICIAL_THEMES`, the official themes by id. The colour helpers (`parseColor`, `contrastRatio`, `toHex`, `toOklch`, `fixContrastPairs`, `pushContrast`…) are exported from the main entry.

## `ThemeGraftError`

`Error` subclass thrown by `resolveTheme` (and by anything that calls it). `error.issues: ThemeIssue[]`; the message lists every issue.

## Constants

| Name                  | Value                                                            |
| --------------------- | ---------------------------------------------------------------- |
| `PREFIX`              | `'tg'`                                                           |
| `EXTENSION_KEY`       | `'dev.themegraft'`                                               |
| `THEME_ATTRIBUTE`     | `'data-tg-theme'`                                                |
| `MODE_ATTRIBUTE`      | `'data-tg-mode'`                                                 |
| `STORAGE_KEYS`        | `{ theme: 'tg:theme', mode: 'tg:mode', brand: 'tg:brand' }`      |
| `CUSTOM_STYLE_ID`     | `'tg-custom-theme'`: the `<style>` holding a generated theme     |
| `SUPPORTED_CONTRACTS` | `['0.1']`                                                        |
| `THEME_MODES`         | `['light', 'dark']`                                              |
| `TOKEN_TYPES`         | the nine supported `$type` values                                |
| `REQUIRED_TOKENS`     | the contract's required token paths                              |
| `CONTRAST_PAIRS`      | `{ foreground, background, min }[]` checked for contract level 2 |

Types exported: `IssueCode`, `ModePreference`, `ResolvedTheme`, `ResolvedToken`, `ThemeDocument`, `ThemeIssue`, `ThemeMeta`, `ThemeMode`, `TokenOverrides`, `TokenType`, `ValidationResult`, `ValidateOptions`, `ResolveOptions`, `CompileOptions`.

## `createRuntime(options)` — `@themegraft/core/runtime`

```ts
function createRuntime(options: RuntimeOptions): ThemeRuntime;

interface RuntimeOptions {
  defaultTheme: string; // used when nothing valid is stored
  defaultMode?: ModePreference; // 'light' | 'dark' | 'system' (default 'system')
  themes?: readonly string[]; // known ids; others are rejected / ignored when stored
  env?: RuntimeEnv; // default: browser globals if present, else nothing (server)
  storage?: StorageLike | null; // overrides env.storage; null turns persistence off
  storageKeys?: { theme: string; mode: string; axes?: string }; // default tg:theme, tg:mode, tg:axes
  defaultAxes?: AxisSelection; // the app's choice per customization axis (ADR 0021)
  injectAxesCss?: boolean; // default true: add <style id="tg-axes"> when axes.css is not loaded
}

interface RuntimeEnv {
  document?: Document;
  storage?: StorageLike | null;
  matchMedia?: (query: string) => MediaQueryList;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface ThemeRuntime {
  getTheme(): string;
  setTheme(id: string): void; // throws for unknown ids; persists
  getMode(): ModePreference; // the choice
  getResolvedMode(): ThemeMode; // what is applied
  setMode(mode: ModePreference): void; // persists
  toggleMode(): void; // opposite of the applied mode, stored as an explicit choice
  getAxes(): AxisSelection; // e.g. { density: 'compact', button: 'pill' }
  setAxis(axis: AxisName, preset: string | null): void; // null = the theme's own; persists
  setAxes(selection: Partial<Record<AxisName, string | null>>): void;
  resetAxes(): void; // back to defaultAxes, then the theme
  applyScope(element: Element, themeId: string, mode?: ThemeMode): void;
  removeScope(element: Element): void;
  subscribe(listener: (state: RuntimeState) => void): () => void;
  hasTheme(id: string): boolean; // configured or registered
  setState(next: Partial<{ theme; mode; axes }>, options?: { persist?: boolean }): void; // one change
  persist(): void; // stores the current theme, mode and axes (ends a preview)
  reset(): void; // default theme, mode and axes; persisted
  registerTheme(id: string, css: string): void; // compileCss output only (checkThemeCss)
  loadThemeCss(url: string, init?: RequestInit): Promise<string>; // fetch + check + register
  destroy(): void; // stops following the system preference and other tabs; attributes stay
}

interface RuntimeState {
  theme: string;
  mode: ModePreference;
  resolvedMode: ThemeMode;
  axes: AxisSelection;
}
```

The runtime only sets `data-tg-theme`, `data-tg-mode` and the `data-tg-<axis>` attributes (on `<html>` and on scope elements); the only style it may add is the static axes stylesheet. `AXES`, `AXIS_NAMES`, `axesCss()`, `axisAttribute()`, `isAxisValue()` and `sanitizeAxes()` are exported from `@themegraft/core` and `@themegraft/core/runtime`; the stylesheet is `@themegraft/core/axes.css`. See [Customize parts](/guide/customize-parts). Blocked or full storage is tolerated: the choice still applies for the page. The runtime follows other tabs through the `storage` event (read only). `checkThemeCss(css)` (also in `@themegraft/core`) returns the theme id of a stylesheet shaped like `compileCss` output, or throws; `themeStyleId(id)` is the `<style>` id `registerTheme` uses.

## `antiFlashSnippet(options)` — `@themegraft/core/snippet`

```ts
function antiFlashSnippet(options: {
  defaultTheme: string;
  defaultMode?: ModePreference;
  themes?: readonly string[];
  storageKeys?: { theme: string; mode: string };
  /** Also paint the theme generated from the user's brand colour (ADR 0018). */
  customTheme?: boolean | { storageKey: string };
  /** Also set the stored customization axes, data-tg-<axis> (ADR 0021). */
  axes?: boolean;
  defaultAxes?: AxisSelection;
  /** Also paint theme, mode and axes of a shared ?<urlParam>=tg1.… code (ADR 0023). */
  urlParam?: string;
  /** Also paint the stored sidebar colour, --tg-nav-custom-* hex values only (ADR 0025). */
  navColor?: boolean | { storageKey: string };
}): string;
```

Returns the JavaScript to put in a `<script>` in `<head>`. See [SSR and no flash](/guide/ssr-and-no-flash).

## Personalization — `@themegraft/core/personalize`

See [Let users personalize the theme](/guide/personalize).

```ts
function themeFromColor(color: string, options?: ThemeFromColorOptions): ThemeDocument;
function themeCssFromColor(color: string, options?: ThemeFromColorOptions): string;
function navColorTokens(color: string): NavColorTokens; // the eight nav.* colours, AA
interface ThemeFromColorOptions {
  id?: string;
  name?: string;
  neutral?: string; // own grey / base colour for neutrals
  contrast?: 'standard' | 'medium' | 'high';
  variant?: 'tonal' | 'vibrant' | 'neutral' | 'mono';
  saturation?: number; // 0–2
}
function createPersonalizer(runtime: ThemeRuntime, options?: PersonalizerOptions): Personalizer;
function pickerController(
  runtime,
  personalizer,
  themes: readonly string[],
  settings?: SettingsController, // adds undo, preview, share, looks and reset all to the picker
): ThemePickerController;
function sanitizeBrandOptions(input: unknown): BrandOptions; // keeps valid options only
```

`themeFromColor` and `themeCssFromColor` are also exported from `@themegraft/core`. The id defaults to `CUSTOM_THEME_ID` (`'custom'`).

| `Personalizer` member                    | What it does                                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| `themeId`                                | id of the generated theme (must be in the runtime's `themes`)                               |
| `getColor()`                             | last brand colour as `#rrggbb`, or `null`                                                   |
| `setColor(color)`                        | generates and injects the CSS, stores it under `tg:brand`, switches the theme               |
| `getNavColor()`                          | custom sidebar colour as `#rrggbb`, or `null`                                               |
| `setNavColor(color)`                     | sets `--tg-nav-custom-*` on `<html>`, stores `tg:nav`, selects `nav: custom`; `null` clears |
| `setColor(color, { persist, activate })` | `persist: false` previews; `activate: false` keeps the theme                                |
| `getColorOptions()`                      | brand options: `neutral`, `contrast`, `variant`, `saturation` (ADR 0025)                    |
| `setColorOptions(options, { persist })`  | regenerates the custom theme with them and stores them in `tg:brand`; throws when invalid   |
| `persist()`                              | stores the current colours (ends a preview)                                                 |
| `subscribe(listener)`                    | called with the new colour; returns an unsubscribe function                                 |
| `destroy()`                              | drops listeners and stops following other tabs                                              |

## Settings — `@themegraft/core/settings`

See [Share, preview, undo and save looks](/guide/personalize#share-preview-undo-and-save-looks) and ADR 0023.

```ts
interface ThemeSettings {
  theme: string;
  mode: ModePreference;
  axes: AxisSelection;
  brand: string | null; // #rrggbb
  navColor: string | null;
  brandOptions: BrandOptions; // { neutral?, contrast?, variant?, saturation? }
}
function encodeSettings(settings: Partial<ThemeSettings>): string; // 'tg1.<base64url JSON>'
function decodeSettings(
  code: unknown,
  options: { themes: readonly string[] | ((id: string) => boolean) },
): Partial<ThemeSettings> | null; // null: not a code; invalid fields are dropped
function createSettings(
  runtime: ThemeRuntime,
  personalizer?: Personalizer | null,
  options?: SettingsOptions,
): SettingsController;

interface SettingsOptions {
  env?: RuntimeEnv;
  storage?: StorageLike | null; // where presets live; null = memory
  presetsKey?: string; // default 'tg:presets'
  historyLimit?: number; // default 50; 0 = off
  maxPresets?: number; // default 30
  urlParam?: string; // preview ?<urlParam>= on start
  initialState?: Partial<ThemeSettings> | string; // server state, applied and stored on start
}

interface SettingsController {
  snapshot(): ThemeSettings;
  restore(snapshot: Partial<ThemeSettings>, options?: { persist?: boolean }): void;
  apply(settings: Partial<ThemeSettings>, options?: { persist?: boolean }): void; // throws on invalid
  commit(): void;
  discard(): void; // puts the stored look back, ends a preview
  reset(): void; // defaults: theme, mode, axes, no sidebar colour, default brand options
  isPreviewing(): boolean;
  exportSettings(): string;
  importSettings(code: string, options?: { persist?: boolean }): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  savePreset(name: string): boolean; // false: storage full or maxPresets reached
  listPresets(): { name: string; settings: Partial<ThemeSettings> }[];
  applyPreset(name: string, options?: { persist?: boolean }): boolean;
  deletePreset(name: string): boolean;
  subscribe(listener: (settings: ThemeSettings) => void): () => void; // once per change
  destroy(): void;
}
```

`encodeSettings`, `decodeSettings`, `SETTINGS_CODE_PREFIX` and `MAX_SETTINGS_CODE_LENGTH` are also exported from `@themegraft/core`.

`PersonalizerOptions`: `themeId`, `env`, `storage` (`null` turns persistence off), `storageKey` (default `tg:brand`), `navStorageKey` (default `tg:nav`) and `defaultColor` (used when the custom theme is restored without a colour; default `#6d5efc`).

## Theme picker — `@themegraft/core/picker`

Importing the entry defines `<tg-theme-picker>` (`ThemePickerElement`). See [Let users personalize the theme](/guide/personalize) and ADR 0025.

| Attribute / property                      | What it does                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| `controller` (property)                   | a `ThemePickerController` (`pickerController(...)`); without it, `themes` makes it run alone |
| `themes`, `default-theme`, `default-mode` | run on its own (runtime, personalizer and, lazily, settings)                                 |
| `axes`                                    | axes offered under Customize (`"density nav"`); `"none"` hides it                            |
| `locale`                                  | `en` or `pt-BR` (`pt`, `pt-*`); default `<html lang>`                                        |
| `labels` (property or JSON attribute)     | any `PickerLabels` strings to override, deep-merged                                          |
| `url-param`                               | query parameter of "Copy link" and of the own controller's preview; default `tg`             |

```ts
function pickerLabels(locale?: string | null, ...overrides: PickerLabelsInput[]): PickerLabels;
const EN_LABELS: PickerLabels;
const PT_BR_LABELS: PickerLabels;
const PICKER_LOCALES: readonly ['en', 'pt-BR'];
```

`AXIS_GROUPS` (`['accessibility', 'style', 'components']`) and `AxisDefinition.group` decide where each axis appears.
