---
'@themegraft/core': minor
'@themegraft/angular': minor
'@themegraft/extract': patch
---

Let end users personalize the theme (ADR 0018). `themeFromColor` builds a contract-complete, WCAG AA theme (light and dark) from one brand colour; `@themegraft/core/personalize` applies and remembers it at runtime; `<tg-theme-picker>` (`@themegraft/core/picker`) lets users pick the theme, light/dark/system and a brand colour; `antiFlashSnippet({ customTheme: true })` paints it before first load. Angular gains `ThemeGraftPickerComponent` and `ThemeGraftService.setBrandColor()`/`brandColor`. The colour toolkit moved from `@themegraft/extract` to `@themegraft/core/color` (still re-exported by extract).
