# ADR 0023 — Settings as one value: share codes, sync, preview, history, saved looks, tenant themes

Status: Accepted (2026-12-11).

## Context

ADR 0018 and 0021 let the end user pick a theme, a mode, a brand colour and customization axes, each kept under its own storage key. The owner wants the most complete personalization possible. A market review of theme pickers asked for: sharing a look as a code or link, following the choice in other tabs and devices, trying a look before keeping it, undo, saved looks, and themes per company loaded at runtime. The picker UI is a separate piece of work; this record covers the API.

## Decision

### One value: `ThemeSettings` and the settings code

- `ThemeSettings` is `{ theme, mode, axes, brand, navColor }` (axes in effect; colours as `#rrggbb` or `null`).
- `encodeSettings()` writes `tg1.<base64url JSON>`: URL-safe, no padding, the digit is the format version. A full code is about 250 characters.
- `decodeSettings(code, { themes })` treats the code as **untrusted** (links, pastes, storage, servers). It refuses anything that is not a string, longer than 2048 characters, without the prefix, outside the base64url alphabet, not valid UTF-8 or not a JSON object. Then each field is kept only if it passes: the theme must be in the given list (or pass the given test, e.g. `runtime.hasTheme`); the mode must be `light`, `dark` or `system`; axes go through `sanitizeAxes` (known axes, known presets); colours go through `parseColor` and are rewritten as `#rrggbb`. Unknown keys, CSS and prototype keys are never read. The brand theme's CSS is always regenerated from the colour.

### `createSettings(runtime, personalizer?, options)` in `@themegraft/core/settings`

A controller over the existing runtime and personalizer, so they keep their own small APIs and storage keys (the anti-flash snippet reads those keys, not the code).

- `exportSettings()` / `importSettings(code)`.
- **Preview**: `apply(settings, { persist: false })` applies without storing; `restore(snapshot)` cancels, `commit()` stores. `snapshot()` returns a copy. The runtime gains `setState(next, { persist })` (theme, mode and the whole axis selection in one notification) and `persist()`; the personalizer's `setColor`/`setNavColor` take `{ persist, activate }`.
- **History**: one step per change, where notifications in the same task are one change (a brand colour switches the theme and the colour: one step). Previews are not recorded until committed. Default 50 steps (`historyLimit`). A new change clears redo.
- **Saved looks**: `savePreset(name)`, `listPresets()`, `applyPreset(name)`, `deletePreset(name)`, stored as `{ name: code }` under `tg:presets` (the same format as share codes, decoded with the same checks on read). `savePreset` and `deletePreset` return `false` when storage is full (the write throws) or `maxPresets` (30) is reached; nothing is lost. Without storage they live in memory.
- **Links**: `urlParam: 'tg'` reads `?tg=` on start and previews it (not stored: `commit()` keeps it). `antiFlashSnippet({ urlParam })` paints its theme, mode and axes before first paint with the same checks; its brand colour is applied when the script runs, because generating CSS is too big for the snippet.
- **Devices**: `initialState` (a code or an object, validated the same way) is applied and stored on start, before the URL, and not recorded as an undo step. `subscribe` reports each change, which is the hook to save it on your server. ThemeGraft ships no backend.

### Other tabs

The runtime and the personalizer listen to the `storage` event for their keys and only **read** (theme, mode and axes revalidated; the colour regenerated, never the stored CSS). Reading never writes, so tabs cannot ping-pong. The settings controller listens for `tg:presets` so preset lists stay in step.

### Tenant themes at runtime

`runtime.registerTheme(id, css)` and `runtime.loadThemeCss(url)` add a theme per company: the CSS goes in `<style id="tg-theme-<id>">` (as `textContent`) and the id becomes known. `checkThemeCss(css)` only accepts the shape `compileCss` emits: an optional compiler header, then `[data-tg-theme="<id>"]` blocks (optionally with `[data-tg-mode]`) for **one** id, holding only `color-scheme` and `--tg-*` declarations, whose values use a fixed list of CSS functions (`var`, `calc`, `color-mix`, colour functions, `cubic-bezier`…) and contain no `\`, `@`, `<`, `>`, braces or comments. Up to 256 kB.

**Risk.** This is a shape check, not a signature: anyone can write CSS of this shape. It limits what tenant CSS can do to setting `--tg-*` variables under its own theme selector: no `url()` (no tracking or data exfiltration through attribute selectors), no `@import`, no other selectors, no markup. A hostile tenant can still make its own theme ugly or unreadable. Load tenant CSS only from origins you control, and keep a Content-Security-Policy.

### `system` for axes

The colour-vision and accessibility axes planned in parallel may want a `system` value that follows a media query (`prefers-contrast`, `prefers-reduced-motion`). Today `AxisDefinition` has no metadata for that, so nothing is added here. If it is needed, it should be CSS only (`@media` inside the axes stylesheet), which needs no JavaScript and works before first paint; only if an axis needs JavaScript should `AxisDefinition` gain a `system: { query, value }` entry that the runtime follows like the colour scheme.

### Angular

`provideThemeGraft` takes `initialState`, `urlParam`, `historyLimit` and `storageKeys.presets` / `storageKeys.nav`. `ThemeGraftService` adds the signals `canUndo`, `canRedo`, `previewing`, `presets` and `navColor`, and the methods `snapshot`, `restore`, `apply`, `commit`, `undo`, `redo`, `exportSettings`, `importSettings`, `savePreset`, `applyPreset`, `deletePreset`, `setNavColor`, `registerTheme`, `loadThemeCss` and `settingsController()`. On the server `initialState` is applied in memory (so SSR renders it) and the URL and storage are not touched.

## Consequences

- A look can be shared, kept, undone and synced with a few lines of app code; the picker can build on this API.
- The settings controller adds about 2 kB gzipped to apps that import it; the runtime gains the storage listener and tenant themes.
- A link's brand colour is not painted before first load.

## Alternatives

- One storage key holding the code instead of the per-part keys: simpler, but changes what the snippet reads and breaks stored choices of 0.1/0.2 users.
- Signing share codes: nothing to protect, since every field is validated against a closed list.
- Accepting tenant CSS as-is: one line, but lets any tenant inject arbitrary CSS into every page.
