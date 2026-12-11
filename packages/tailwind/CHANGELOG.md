# @themegraft/tailwind

## 0.2.0

### Minor Changes

- Chart colours (ADR 0024): `bg-`, `text-`, `fill-`, `stroke-`, `border-chart-1…8` from `color.chart.N`, with fallbacks; the `vision` axis reorders them with no change.
- Tokens of ADR 0022: `bg-selection`, `text-selection-foreground`, `scrollbar-thumb`/`scrollbar-track` colours, `tracking-body`, `mt-paragraph`/`space-y-paragraph`. `text-*` sizes follow the text-size axis.
- Shell and extra colour utilities (ADR 0021): `bg-nav`, `text-nav-foreground`, `bg-nav-hover`, `bg-nav-active`, `w-nav`, `h-nav-item`, `rounded-nav-item`, `*-info`, `*-secondary`, `*-{success,warning,danger,info}-subtle(-foreground)`, `*-surface-2/3`, `*-text-2/3`, `*-inverse(-foreground)`, all with fallbacks. Customization axes apply with no change.
- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks. Tailwind: `rounded-button|input|card|badge`, `shadow-button|card|input`, `bg-card`, `bg-input`, `border-input-border`, `h-control`, `px-button`, `p-card`, `leading-heading`, `tracking-label`, `backdrop-blur-card`.
- 28e4f46: New integrations (ADR 0019): any ThemeGraft theme now styles apps built on component libraries, live with theme and mode. `@themegraft/tailwind`: Tailwind CSS v4 theme variables (`bg-primary`, `rounded-md`, `font-heading`, `dark:` on `data-tg-mode`). `@themegraft/material`: every Angular Material M3 system token (`--mat-sys-*`) from `--tg-*`, scoped themes included. `@themegraft/primeng`: `ThemeGraftPreset` (Aura) and `withThemeGraft()` for PrimeUIX presets, with `@primeuix/themes` 2 (PrimeNG 20 and 21; PrimeNG 22 uses the commercial PrimeUI License and is not supported).
