# ADR 0018 — End-user personalization: theme from one colour and a ready-made picker

Status: Accepted (2026-12-07).

## Context

ThemeGraft let developers ship themes and switch them. The owner wants the **end user** of an app to personalize it: pick a theme, light/dark/system, and a brand colour of their own. Layout switching is out of scope for now.

Two pieces already existed: the runtime (attributes plus persistence, ADR 0009) and, in `@themegraft/extract`, a colour toolkit with WCAG contrast fixes. Neither could build a theme in the browser from one colour, and there was no UI to drop in.

## Decision

### `themeFromColor` in core, colour toolkit moved to core

- `themeFromColor(color, { id, name })` returns a contract-complete DTCG theme (light and dark) from one brand colour. `themeCssFromColor` returns the same theme compiled to CSS. Both are in `@themegraft/core` and in the new entry `@themegraft/core/personalize`.
- **Deterministic**: pure OKLCH maths, no randomness, no clock.
- **WCAG 2.2 AA guaranteed** on every `CONTRAST_PAIRS` entry in both modes (and on `success`/`warning` with their foregrounds). The brand colour is kept as `primary` when white or a deep ink of its hue reads on it; otherwise its lightness moves the shortest way that makes one of them read. Text pairs are then pushed in lightness (`pushContrast`), with pure black or white as the last resort, which always reaches 4.58:1. A unit test checks 500 seeded random colours plus edge colours.
- Neutrals carry a little of the brand hue (low chroma). `accent` is the brand hue turned 40°. `danger`, `success` and `warning` keep fixed hues. Everything that is not colour (fonts, sizes, radii, spacing, shadows, motion) is the official `minimal` theme's; a test keeps the copy in sync.
- The colour toolkit (`parseColor`, `contrastRatio`, OKLCH helpers, `pushContrast`) moves from `@themegraft/extract` to `@themegraft/core/color`; `@themegraft/extract` re-exports it, so its public API does not change.
- To keep the personalization entries small and free of zod, `FONT_WEIGHT_NAMES` moves to `constants.ts` (so `compileCss` no longer imports the schema), and `themeCssFromColor` builds the resolved theme directly instead of going through the validator. A test checks that its output equals `compileCss(resolveTheme(themeFromColor(...)))`.

### Applying a generated theme at runtime

- `createPersonalizer(runtime, options)` generates the CSS, puts it in one `<style id="tg-custom-theme">` (created or replaced), stores `{ color, css }` under `tg:brand`, and calls `runtime.setTheme('custom')`. Theme and mode stay with the runtime; the generated theme is one more theme id, which the app lists in `themes` to enable it.
- On start it restores the stored colour and **regenerates** the CSS from it; the stored CSS is never trusted by the runtime.
- Server-safe like the runtime: without a document it keeps the colour in memory.
- `antiFlashSnippet({ customTheme: true })` injects the stored CSS (as `textContent`) before the first paint, so a returning user does not see the default theme first. The option is off by default, so the snippet (and its CSP hash) does not change for existing apps.

### The picker: a custom element in core, wrapped by Angular

- `<tg-theme-picker>` lives in `@themegraft/core/picker` instead of a new package. It needs only core; a separate package would add release and install steps for about 4 kB gzipped. The entry is the only side-effect module of core (it defines the element on import, browser only), and `package.json` `sideEffects` says so.
- **Light DOM**, not shadow DOM: each theme card is a scope of its own theme (`data-tg-theme` on the swatch), which only works when the page's theme CSS reaches it; apps can also restyle it. Styles go in one `<style>` in `<head>`, with `:where()` so app CSS wins.
- Two ways to drive it: a `controller` property (`pickerController(runtime, personalizer, themes)`), or, with a `themes` attribute, it creates its own runtime and personalizer. Without either it waits, so a framework can set the controller after inserting it.
- Accessibility: native radio groups in `fieldset`/`legend` (arrow keys for free), labelled colour well and hex field, `aria-invalid` plus a polite live hint, focus rings from `--tg-color-focus-ring`, targets at least 24 px, no motion under `prefers-reduced-motion`.
- `@themegraft/angular` adds `ThemeGraftPickerComponent` (`<themegraft-theme-picker />`), which renders `<tg-theme-picker>` and sets its controller from `ThemeGraftService`. The service gains `brandColor` (signal), `setBrandColor()` and `pickerController()`. One UI implementation to keep accessible and premium instead of two.

## Consequences

- Personalization works with no build step and no server.
- UI strings are English only for now; translations would need a `labels` property.
- The generated theme always uses `minimal`'s typography and shape; deriving those from the active theme would need the resolver (and zod) in the browser.

## Alternatives

- Shadow DOM: better encapsulation, but theme cards could not preview other themes and apps could not restyle the picker.
- A native Angular template for the picker: renders on the server, but duplicates the markup, styles and accessibility work.
- A new `@themegraft/elements` package: cleaner boundaries, more release overhead for one element.
- Generating only the primary colour on top of the active theme: smaller change, but contrast could not be guaranteed against colours the generator does not control.
