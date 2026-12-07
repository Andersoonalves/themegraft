---
'@themegraft/tailwind': minor
'@themegraft/material': minor
'@themegraft/primeng': minor
---

New integrations (ADR 0019): any ThemeGraft theme now styles apps built on component libraries, live with theme and mode. `@themegraft/tailwind`: Tailwind CSS v4 theme variables (`bg-primary`, `rounded-md`, `font-heading`, `dark:` on `data-tg-mode`). `@themegraft/material`: every Angular Material M3 system token (`--mat-sys-*`) from `--tg-*`, scoped themes included. `@themegraft/primeng`: `ThemeGraftPreset` (Aura) and `withThemeGraft()` for PrimeUIX presets, `@primeuix/themes` 2 and 3.
