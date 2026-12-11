# @themegraft/primeng

## 0.2.0

### Minor Changes

- Customization axes (ADR 0021): form field and button vertical padding follow `--tg-control-height`, so the density axis reaches PrimeNG components.
- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks. PrimeNG: form field colours, radius and padding; focus ring; card background, radius, shadow and padding; button radius, padding and weight.
- 28e4f46: New integrations (ADR 0019): any ThemeGraft theme now styles apps built on component libraries, live with theme and mode. `@themegraft/tailwind`: Tailwind CSS v4 theme variables (`bg-primary`, `rounded-md`, `font-heading`, `dark:` on `data-tg-mode`). `@themegraft/material`: every Angular Material M3 system token (`--mat-sys-*`) from `--tg-*`, scoped themes included. `@themegraft/primeng`: `ThemeGraftPreset` (Aura) and `withThemeGraft()` for PrimeUIX presets, with `@primeuix/themes` 2 (PrimeNG 20 and 21; PrimeNG 22 uses the commercial PrimeUI License and is not supported).
