# @themegraft/material

## 0.2.0

### Minor Changes

- Focus indicators follow the focus and contrast axes (ADR 0022): `--mat-focus-indicator-border-color` and `-width` read `--tg-color-focus-ring` and `--tg-focus-width`.
- Customization axes (ADR 0021): button heights and form-field density follow `--tg-control-height`, `mat-sidenav` and nav lists the shell tokens; the mapping is also declared on elements carrying an axis attribute.
- Theme personality (ADR 0020): optional typography, density, border, focus and component tokens (`input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`, `control.*`, `font.label.*`…). A contract-complete theme that leaves one out gets a default derived from its required tokens, so 0.1.0 themes, AI-made themes and `themeFromColor` output compile to the same variables; the official themes use them for six distinct looks. Material: button shape, padding, weight, case and tracking; card and form-field shape and colours; heading weights.
- 28e4f46: New integrations (ADR 0019): any ThemeGraft theme now styles apps built on component libraries, live with theme and mode. `@themegraft/tailwind`: Tailwind CSS v4 theme variables (`bg-primary`, `rounded-md`, `font-heading`, `dark:` on `data-tg-mode`). `@themegraft/material`: every Angular Material M3 system token (`--mat-sys-*`) from `--tg-*`, scoped themes included. `@themegraft/primeng`: `ThemeGraftPreset` (Aura) and `withThemeGraft()` for PrimeUIX presets, with `@primeuix/themes` 2 (PrimeNG 20 and 21; PrimeNG 22 uses the commercial PrimeUI License and is not supported).
