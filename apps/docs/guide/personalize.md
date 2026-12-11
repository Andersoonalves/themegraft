# Let users personalize the theme

Your users can pick a theme, choose light, dark or system, and brand the app with a colour of their own. ThemeGraft generates a complete theme from that one colour in the browser, keeps every text pair at WCAG 2.2 AA and remembers the choice across reloads. No build step and no server call.

![The theme picker](https://raw.githubusercontent.com/Andersoonalves/themegraft/main/docs/screenshots/personalize-light.png)

## Drop in the picker (plain HTML)

`<tg-theme-picker>` is a framework-free custom element. List the themes you ship CSS for, plus `custom` to offer the brand colour control:

```html
<head>
  <!-- before your stylesheets: paints the saved choice, generated theme included -->
  <script>
    /* antiFlashSnippet({ defaultTheme: 'minimal', themes: [...], customTheme: true }) */
  </script>
  <link rel="stylesheet" href="/themes/minimal.css" />
  <link rel="stylesheet" href="/themes/midnight.css" />
</head>
<body>
  <tg-theme-picker themes="minimal midnight custom" default-theme="minimal"></tg-theme-picker>
  <script type="module">
    import '@themegraft/core/picker';
  </script>
</body>
```

With the `themes` attribute the element runs on its own: it creates the runtime, applies the choice to `<html>` and saves it in `localStorage` (`tg:theme`, `tg:mode`, `tg:brand`). Optional attributes: `default-theme` (first listed theme by default) and `default-mode` (`system` by default).

If your app already has a runtime, give the picker a controller instead of attributes, so there is a single source of truth:

```js
import { createRuntime } from '@themegraft/core/runtime';
import { createPersonalizer, pickerController } from '@themegraft/core/personalize';
import '@themegraft/core/picker';

const themes = ['minimal', 'midnight', 'custom'];
const runtime = createRuntime({ themes, defaultTheme: 'minimal' });
const personalizer = createPersonalizer(runtime);
document.querySelector('tg-theme-picker').controller = pickerController(
  runtime,
  personalizer,
  themes,
);
```

## Angular

Add `'custom'` to the configured themes and drop in the component. It wraps `<tg-theme-picker>` and drives it with `ThemeGraftService`, so `theme()`, `mode()` and `brandColor()` follow every pick.

```ts
provideThemeGraft({ themes: ['minimal', 'midnight', 'custom'], defaultTheme: 'minimal' });
```

```ts
import { ThemeGraftPickerComponent } from '@themegraft/angular';

@Component({
  imports: [ThemeGraftPickerComponent],
  template: `<themegraft-theme-picker />`,
})
export class SettingsPage {}
```

Without the picker, call `inject(ThemeGraftService).setBrandColor('#7c3aed')` from your own UI. On the server the element renders empty and fills itself in on the client.

## Without any UI: `themeFromColor`

```js
import { themeFromColor, themeCssFromColor } from '@themegraft/core';

const theme = themeFromColor('#7c3aed', { id: 'acme', name: 'Acme' }); // DTCG theme file
const css = themeCssFromColor('#7c3aed', { id: 'acme' }); // [data-tg-theme="acme"] { ... }
```

- **Deterministic**: the same colour always gives the same theme.
- **Contract complete**, light and dark, with `accent`, `success` and `warning` too. Fonts, sizes, radii, spacing, shadows and motion come from the official `minimal` theme.
- **WCAG 2.2 AA guaranteed** on every contract pair (`CONTRAST_PAIRS`) in both modes. The brand colour stays the primary whenever its text can read on it; otherwise its lightness moves the least possible. In dark mode, very deep or very light brand colours are brought into a readable band.
- Also available in Node, so a server can store or prerender the generated CSS.
- Options `neutral`, `contrast`, `variant` and `saturation` tune it: see [Colours, charts and colour vision](./colors).

## Customize parts

Below the brand colour, the picker has a collapsible **Customize** section: density, corners, text size, typeface, text spacing, shadows, borders, focus ring, motion, buttons, fields, cards, sidebar, badges, tables and contrast, each with "Theme" (the theme's own look) and its presets, plus "Reset to theme". Choices are saved under `tg:axes`. Limit it with `axes="density button nav"` or hide it with `axes="none"`. See [Customize parts without changing the theme](./customize-parts).

## Share, preview, undo and save looks

`createSettings` from `@themegraft/core/settings` joins the runtime and the personalizer into one value, `{ theme, mode, axes, brand, navColor }`:

```js
import { createSettings } from '@themegraft/core/settings';

const settings = createSettings(runtime, personalizer, { urlParam: 'tg' });

// Share: a short URL-safe code, e.g. https://app.example/?tg=tg1.eyJ0aGVtZSI6…
const code = settings.exportSettings();
settings.importSettings(code); // false when it is not a settings code

// Try before keeping: nothing is stored until commit()
const before = settings.snapshot();
settings.apply({ theme: 'midnight', axes: { density: 'compact' } }, { persist: false });
settings.restore(before); // cancel
settings.commit(); // or keep

// Undo / redo (one step per change, 50 kept)
settings.undo();
settings.redo();

// Saved looks, under tg:presets
settings.savePreset('Night shift'); // false when storage is full: show a message
settings.listPresets(); // [{ name, settings }]
settings.applyPreset('Night shift');
settings.deletePreset('Night shift');
```

A code is **untrusted input**: only themes your runtime knows, known modes and axis presets, and colours (regenerated into CSS) are used. Nothing else in it is read, and it can never carry CSS.

With `urlParam`, a `?tg=` link is **previewed** on load: call `commit()` (for example from a "Keep this look" button) to store it.

### Other tabs and other devices

Open tabs follow each other's changes on their own (the `storage` event); nothing to set up.

To follow the user across devices, keep the code on your server: hydrate with `initialState` and save on change.

```js
const settings = createSettings(runtime, personalizer, {
  initialState: await fetch('/api/me/theme').then((r) => r.text()), // a code, or an object
});
settings.subscribe(() => {
  if (settings.isPreviewing()) return; // only what the user kept
  fetch('/api/me/theme', { method: 'PUT', body: settings.exportSettings() });
});
```

Debounce the request if your UI changes settings on every drag. In Angular, `provideThemeGraft({ initialState })` does the same, also during server rendering.

### Themes per company (multi-tenant)

```js
const id = await runtime.loadThemeCss(`/tenants/${tenant}/theme.css`); // or runtime.registerTheme(id, css)
runtime.setTheme(id);
```

Only CSS shaped like `compileCss` output for one theme is accepted (`checkThemeCss`): `--tg-*` variables under `[data-tg-theme="<id>"]`, no `url()`, `@import`, other selectors or comments. This limits what tenant CSS can do; it does not prove who wrote it. Serve tenant CSS from your own origin and keep a Content-Security-Policy.

## No flash after a reload

`createPersonalizer` stores the colour and its CSS under `tg:brand`. Pass `customTheme: true` (and `axes: true` for the customized parts) to `antiFlashSnippet` and the snippet injects that CSS before the first paint, so a returning user never sees the default theme first. The runtime then regenerates the CSS from the colour alone, so a tampered store cannot change more than the theme.

## Accessibility

- Native radio groups: Tab reaches each group, arrow keys move inside it.
- Every control has a visible label; the colour field reports invalid input through `aria-invalid` and a polite live hint.
- Focus rings use `--tg-color-focus-ring`, targets are at least 24 px, motion stops under `prefers-reduced-motion`.
- The element is styled only with `--tg-*` tokens, in light DOM and with low specificity (`:where`), so your own CSS can restyle it.

Decision records: ADR 0018 and ADR 0023 in the repository.
