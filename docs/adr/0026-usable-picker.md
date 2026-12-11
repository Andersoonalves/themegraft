# ADR 0026 — A picker people can use: looks, switches and pictures

Status: Accepted (2026-12-11). Part of the unpublished 0.2.0. Builds on ADRs 0021–0025.

## Context

After ADR 0025 the "Customize" part of `<tg-theme-picker>` (and the playground column, which had its own copy) was a wall of segmented controls: one per axis, each starting with an italic "Theme" option, then three to five technical words ("protan/deutan", "Follow system", "Subtle / Ring / Bold") wrapping over two lines. The owner: "very hard to use; it has to be usual and easy for the customer to personalize".

## What people already know

Settings screens that ordinary people use every day agree on a few things:

- **Pictures, not words.** Slack and Discord show each theme as a small rendering of the app; GitHub's Appearance page previews every theme as a card; Shopify's theme editor shows the store while you change settings. Material Theme Builder and Radix Themes' `ThemePanel` (developer tools) do the same for colour and radius.
- **A slider for text size, with a sample.** iOS (Settings › Accessibility › Display & Text Size › Larger Text), Android (Display size and text, with a preview) and Windows (Accessibility › Text size, "Text size preview") all use one slider between a small and a big "A", with sample text that changes as you drag.
- **On/off switches for accessibility, named by what they do.** iOS "Increase Contrast", "Reduce Motion", "Bold Text"; Android "High contrast text", "Bold text"; Discord "Reduced Motion" (which follows the system unless you change it). Nobody asks people to pick "Full / Reduced / None / Follow system".
- **Colour-blind options named in plain words, shown with colours.** GitHub's colour-blind themes; status colours shown as dots.
- **Ready-made combinations before loose parts.** Discord's UI density (Compact / Default / Spacious), Slack's and Linear's preset themes before a custom one, tweakcn's presets before every token.
- **Few choices up front, the rest folded.** Current value visible; "Reset" next to what changed; no "default" option repeated in every row.

References:
[iOS Display & Text Size](https://support.apple.com/111773),
[Android text and display settings](https://support.google.com/accessibility/android/answer/11183305),
[Windows: make text bigger](https://support.microsoft.com/en-us/accessibility/windows/make-text-and-apps-bigger),
[GitHub theme settings](https://docs.github.com/en/get-started/accessibility/managing-your-theme-settings),
[Slack themes](https://slack.com/help/articles/205166337),
[Discord appearance](https://support.discord.com/hc/articles/207260127) and [reduced motion](https://support.discord.com/hc/en-us/articles/360040613412),
[Linear custom themes](https://linear.app/docs/custom-themes),
[Shopify theme settings](https://help.shopify.com/en/manual/online-store/themes/customizing-themes/theme-editor/theme-settings),
[Radix Themes ThemePanel](https://www.radix-ui.com/themes/docs/theme/overview),
[Material Theme Builder](https://material-foundation.github.io/material-theme-builder/),
[tweakcn](https://github.com/jnsahaj/tweakcn).

## Decision

The picker is laid out top to bottom as: **Theme** (cards) → **Appearance** (light/dark/system with icons) → **Brand colour** (eight swatches, then any colour; generator options folded) → **Style** → **Reading and accessibility** → **Fine-tune** (folded) → Share / My looks, with Undo, Redo and Reset all on top.

- **Style looks.** `STYLE_LOOKS` in `@themegraft/core` (`looks.ts`): As designed (no axes), Compact, Comfortable, Rounded, Classic, Editorial. Each is a card drawn as a mini screen _with its own axes applied_, so it shows the real result. Picking one sets its axes and clears the other look axes (`lookSelection`) in one change: `ThemePickerController.setAxes` (one undo step). `activeLook(axes)` marks the card that matches.
- **Reading and accessibility.** A text size slider over `TEXT_SIZES` (`md` = the theme's size, stores nothing), with "A … A", the value in words (`aria-valuetext`) and a live sample; it commits on release. `ACCESSIBILITY_SWITCHES`: Increase contrast (`contrast: more`), Reduce motion (`motion: reduced`), Easy-to-read font (`font: legible`), More space between text (`spacing: relaxed`), Bold focus outline (`focus: bold`) — native checkboxes with `role="switch"`; on picks the value, off gives the theme back; a `system` value shows the switch on with "On, following your device". Colour-blind friendly colours are tiles of status and chart colour dots.
- **Fine-tune.** Generated from `AXES` and `AXIS_GROUPS` (a new axis appears with no picker change); text size and colour vision are complete above and not repeated. Every value is a tile drawn with that preset (`AXIS_SAMPLES` says which mini preview an axis uses; an axis without one gets a text tile). No "Theme" tile: leaving a part alone is the theme; each part shows its current value ("Theme default" otherwise) and a Reset when changed.
- **What changed.** Each section heading has a count of changed items and a Reset for that section only; Fine-tune's summary has the total.
- **Plain words.** English and pt-BR labels rewritten ("Like my device", "Red and green", "Blue and yellow", "Colour-blind friendly colours"); `PickerLabels` gains `style`, `lookNames`, `lookHints`, `reading`, `textSize`, `textSample`, `switches`, `followingSystem`, `fineTune`, `fineTuneHint`, `themeValue`, `otherColor`, `swatchNames`, `reset`, `resetItem`, `changed`, `sampleButton`, `sampleBadge`.
- **One experience in the playground.** The playground's right column is now the same `<tg-theme-picker>` (with the official theme names), followed by a separate **Developer** area: generate from image or website, the theme JSON editor, and the code.
- **Accessibility.** Native radios, checkboxes and range; visible focus; tiles and cards are labels of visually hidden inputs (arrow keys move inside a group); AA tokens; switch knobs use `muted-foreground` so they stay visible in dark mode; no transitions under `prefers-reduced-motion`; RTL-aware switches.

## Consequences

- Metadata is exported (`STYLE_LOOKS`, `STYLE_LOOK_AXES`, `activeLook`, `lookSelection`, `ACCESSIBILITY_SWITCHES`, `TEXT_SIZES`, `TEXT_SIZE_DEFAULT`, `BRAND_SWATCHES`, `AXIS_SAMPLES`), so apps can build their own settings screen with the same choices.
- The picker injects the axes stylesheet as soon as it mounts (the tiles need it), unless the page already has it.
- Size: esbuild, minified, gzip -9, settings chunk excluded: the picker entry is 91.9 KB / 29.2 KB gzip (was 70.0 KB / 23.6 KB). The growth is the axes CSS for the previews, the mini preview styles and the extra labels in two languages.
- Test ids changed: per-axis `<select>`s became `tgp-axis-<axis>-<value>` radios; new `tgp-look-<id>`, `tgp-text-size`, `tgp-switch-<axis>`, `tgp-reset-<section>`.
