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

With the `themes` attribute the element runs on its own: it creates the runtime, applies the choice to `<html>` and saves it in `localStorage` (`tg:theme`, `tg:mode`, `tg:brand`, `tg:axes`, `tg:nav`, `tg:presets`). Optional attributes: `default-theme` (first listed theme by default), `default-mode` (`system` by default), `axes`, `locale`, `labels` and `url-param` (below).

### What the picker offers

Laid out like the display settings of a phone or an app's Appearance page (ADR 0026): pictures before words, a few big choices first, the details folded away.

| Section                   | What the user can do                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Toolbar                   | Undo, Redo, Reset all (default theme, mode and parts, no sidebar colour, default colour options)                                                                                                                         |
| Preview bar               | Shown while a shared look is on screen but not stored: **Keep this** or **Discard**                                                                                                                                      |
| Theme · Appearance        | Theme cards that preview themselves; Light / Dark / System with icons                                                                                                                                                    |
| Brand colour              | Eight ready swatches, then any colour (well + hex) when `custom` is listed; **Colour options**: neutral tint, text contrast, style, saturation                                                                           |
| Style                     | Six looks drawn as mini screens — As designed, Compact, Comfortable, Rounded, Classic, Editorial — each setting several parts at once                                                                                    |
| Reading and accessibility | A text size slider (A … **A**) with a live sample; on/off switches: Increase contrast, Reduce motion, Easy-to-read font, More space between text, Bold focus outline; colour-blind friendly colours shown as colour dots |
| Fine-tune (folded)        | Every part on its own, each value drawn as a mini preview (buttons, fields, cards, sidebar with a colour for "Custom colour", corners, shadows, borders, density, tables, badges, typeface…)                             |
| Share                     | Copy code, Copy link (`?tg=`), Paste a code (validated; a friendly error otherwise; a good one is previewed)                                                                                                             |
| My looks                  | Save under a name, Apply, Delete; a message when storage is full                                                                                                                                                         |

There is no "Theme" option to pick: a part you leave alone keeps the theme's design. Each section shows how many things you changed and a **Reset** that clears only that section, and each part in Fine-tune shows its current value and its own Reset. A switch that is on because of `system` (motion and contrast following the device) says so. Fine-tune is generated from `AXES` and grouped by `AXES[axis].group`, so an axis added later shows up there by itself; text size and colour vision are complete in Reading, so they are not repeated. `axes="density button nav"` limits what is shown (a look or a switch whose parts are not listed disappears); `axes="none"` hides it all. The undo, preview, share and looks controls appear when the picker has a settings controller: a picker running from attributes loads one by itself, right after the first paint.

The looks, switches, swatches and the kind of mini preview of each axis are plain data in `@themegraft/core` (`STYLE_LOOKS`, `activeLook`, `lookSelection`, `ACCESSIBILITY_SWITCHES`, `TEXT_SIZES`, `BRAND_SWATCHES`, `AXIS_SAMPLES`), so an app can build its own settings screen with the same choices.

![The complete picker in Brazilian Portuguese](https://raw.githubusercontent.com/Andersoonalves/themegraft/main/docs/screenshots/picker-complete-ptbr.png)

### Language and your own words

The picker ships English and Brazilian Portuguese (every label, axis and value). It follows `<html lang>`; set `locale` to force one (`pt`, `pt-BR` and any `pt-*` give Portuguese, anything else English). Override any string, at any depth, with `labels`:

```html
<tg-theme-picker
  themes="minimal midnight custom"
  locale="pt-BR"
  labels='{"keep":"Usar este","axes":{"nav":{"label":"Barra lateral"}}}'
></tg-theme-picker>
```

```js
picker.labels = { theme: 'Look', themeNames: { midnight: 'Night' } };
```

`pickerLabels(locale, ...overrides)`, `EN_LABELS` and `PT_BR_LABELS` are exported from `@themegraft/core/picker` for your own UI.

If your app already has a runtime, give the picker a controller instead of attributes, so there is a single source of truth:

```js
import { createRuntime } from '@themegraft/core/runtime';
import { createPersonalizer, pickerController } from '@themegraft/core/personalize';
import '@themegraft/core/picker';

const themes = ['minimal', 'midnight', 'custom'];
const runtime = createRuntime({ themes, defaultTheme: 'minimal' });
const personalizer = createPersonalizer(runtime);
const settings = createSettings(runtime, personalizer, { urlParam: 'tg' }); // optional
document.querySelector('tg-theme-picker').controller = pickerController(
  runtime,
  personalizer,
  themes,
  settings, // leave out to hide undo, preview, share and looks
);
```

(`createSettings` comes from `@themegraft/core/settings`.)

## Angular

Add `'custom'` to the configured themes and drop in the component. It wraps `<tg-theme-picker>` and drives it with `ThemeGraftService` (settings included), so `theme()`, `mode()`, `axes()`, `brandColor()`, `brandOptions()`, `navColor()`, `canUndo()`, `previewing()` and `presets()` follow every pick. Inputs: `axes`, `locale` and `labels`; "Copy link" uses the configured `urlParam` (default `tg`).

```ts
provideThemeGraft({ themes: ['minimal', 'midnight', 'custom'], defaultTheme: 'minimal' });
```

```ts
import { ThemeGraftPickerComponent } from '@themegraft/angular';

@Component({
  imports: [ThemeGraftPickerComponent],
  template: `<themegraft-theme-picker locale="pt-BR" [labels]="{ keep: 'Usar este' }" />`,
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

Below the brand colour, the picker offers **Style** looks and **Reading and accessibility**, then a folded **Fine-tune** with every axis in three groups (Reading, Style, Parts), each value drawn as a mini preview, plus "Reset to theme". Choices are saved under `tg:axes`. Limit it with `axes="density button nav"` or hide it with `axes="none"`. See [Customize parts without changing the theme](./customize-parts).

### Brand colour options

`personalizer.setColorOptions({ neutral, contrast, variant, saturation })` regenerates the custom theme with [the generator options](./colors) and stores them with the colour (`tg:brand`); `getColorOptions()` reads them. They travel in share codes and saved looks (`ThemeSettings.brandOptions`) and undo like any other change.

## Share, preview, undo and save looks

The picker does all of this for the user. In code, `createSettings` from `@themegraft/core/settings` joins the runtime and the personalizer into one value, `{ theme, mode, axes, brand, navColor, brandOptions }`:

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
settings.discard(); // or: put the stored look back
settings.commit(); // or keep
settings.reset(); // back to the defaults, one undo step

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

With `urlParam`, a `?tg=` link is **previewed** on load: call `commit()` (for example from a "Keep this look" button) to store it, or `discard()`. Both remove the parameter from the address, so a reload does not preview it again.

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

`createPersonalizer` stores the colour, its options and its CSS under `tg:brand`, and the sidebar colour with its computed variables under `tg:nav`. Pass `customTheme: true`, `navColor: true` and `axes: true` (and `urlParam: 'tg'` for shared links) to `antiFlashSnippet`, and the snippet paints all of it before the first paint, so a returning user never sees the default look first. The runtime then regenerates the CSS from the colour alone, and the snippet only sets `--tg-nav-custom-*` variables holding hex colours, so a tampered store cannot change more than the look.

## Accessibility

- Native radio groups: Tab reaches each group, arrow keys move inside it. Sections are native `<details>`; forms submit with Enter.
- Every control has a visible label; invalid input is reported through `aria-invalid`, `aria-describedby` and a message marked with a border (not colour text alone).
- One polite live region (`role="status"`) announces every result: copied, saved, applied, deleted, kept, discarded, reset.
- After a pasted code, focus moves to **Keep this**; after a delete, to the next look (or the name field).
- Focus rings use `--tg-color-focus-ring`, targets are at least 24 px, motion stops under `prefers-reduced-motion`.
- The element is styled only with `--tg-*` tokens, in light DOM and with low specificity (`:where`), so your own CSS can restyle it.

Decision records: ADR 0018, ADR 0023 and ADR 0025 in the repository.
