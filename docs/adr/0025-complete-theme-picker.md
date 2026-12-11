# ADR 0025 — The complete theme picker

Status: Accepted (2026-12-11). Part of the unpublished 0.2.0. Builds on ADRs 0018, 0021–0024.

## Context

ADRs 0021–0024 added 17 customization axes, a settings runtime (share codes, preview, undo, saved looks) and brand-colour options, but `<tg-theme-picker>` still showed one flat list of selects in English and nothing else. The owner wants the most complete personalization an end user can reach without code, in English and Brazilian Portuguese.

## Decision

- **Text.** Every string lives in `PickerLabels` (`@themegraft/core/picker`): English built from the axis metadata, a full `pt-BR` pack (every axis and value), and `pickerLabels(locale, ...layers)` which deep-merges partial overrides. The element reads `locale` (default `<html lang>`; `pt` and `pt-*` map to `pt-BR`, anything else to English) and `labels` (a property, or a JSON attribute). An app `aria-label` wins over ours.
- **Grouped Customize.** `AxisDefinition.group` (`accessibility`, `style`, `components`) is required, so a new axis lands in its group with no picker change; `AXIS_GROUPS` gives the order. Each group is a collapsible `<details>` with a count of changed axes. `axes="…"` still limits, and empty groups disappear. On axes with `AxisDefinition.system`, the `system` value reads "Follow system". Accessibility also offers an "Extra-legible font" checkbox (`font: legible`).
- **Sidebar colour.** With `nav: custom`, a colour field (well + hex) drives `setNavColor`.
- **Brand options.** `personalizer.getColorOptions()` / `setColorOptions()` keep `neutral`, `contrast`, `variant`, `saturation` (`BrandOptions`, cleaned by `sanitizeBrandOptions`) next to the colour in `tg:brand`; the stored CSS already carries them, so the anti-flash snippet needs nothing new. `ThemeSettings.brandOptions` puts them in share codes, undo and saved looks. The picker shows them under "Colour options"; the saturation slider commits on release (one undo step).
- **Sidebar colour before first paint.** `tg:nav` now also stores the computed `--tg-nav-custom-*` values; `antiFlashSnippet({ navColor: true })` sets only `--tg-nav-custom-*` names holding hex colours.
- **Settings in the picker.** `pickerController(runtime, personalizer, themes, settings?)`. With settings: undo/redo and "Reset all" (`settings.reset()`: default theme, mode and axes via `runtime.reset()`, no sidebar colour, default brand options; brand colour kept; one undo step), a preview bar "Keep this / Discard" (`commit()` / new `discard()`, both drop the `?tg=` parameter from the address), "Share" (copy code, copy link, paste a code → validated, previewed, friendly error) and "My looks" (save by name, apply, delete, "full" message). Without settings those controls are hidden, so custom controllers keep working.
- **Accessibility.** Native controls only (radio groups, selects, checkbox, range with `aria-valuetext`, forms submit on Enter), visible labels, `aria-invalid` + `aria-describedby` errors drawn with a border, not colour text alone, one `role="status"` live region for every message, focus moved to the preview bar after a paste and to the next item after a delete, AA tokens, no motion under `prefers-reduced-motion`.
- **Size.** The picker entry stays free of zod. A picker running on its own loads the settings module with `import()` after first paint. Measured with esbuild (minified, gzip -9): initial picker 69.9 KB / 24.5 KB gzip (was 50.8 KB / 17.2 KB) plus a 5.1 KB / 2.3 KB lazy settings chunk; most of the base is the colour generator.

## Consequences

- A new axis needs a `group` and a `pt-BR` entry; the type of `PT_BR_LABELS.axes` fails typecheck until it has one.
- The element still uses light DOM and `:where()` styles, so apps restyle it with their own CSS.
