# ADR 0019 — Component library integrations: Tailwind CSS, Angular Material, PrimeNG

Status: Accepted (2026-12-07). Brings forward the "optional mapping packages" of roadmap v0.4.

## Context

A ThemeGraft theme styles an app whose own CSS reads `--tg-*`. Most apps are built on a component library with its own token system: Tailwind's theme variables, Angular Material's M3 system tokens (`--mat-sys-*`), PrimeNG's PrimeUIX design tokens (`--p-*`). The owner wants any ThemeGraft theme, including generated ones, to restyle such apps without touching their screens, and to keep switching theme and mode live. Layout presets stay out of scope.

## Decision

### One mapping package per library, made of references only

- `@themegraft/tailwind`, `@themegraft/material` and `@themegraft/primeng` map the library's tokens to `var(--tg-*)`. They hold no colors of their own, so one mapping serves every theme and every mode, and switching stays an attribute change (ADR 0009). No build step generates per-theme files.
- Required tokens are used directly; optional ones always carry a fallback to a required token (or, for PrimeNG severities, to the base preset's hue), so any contract-complete theme works.
- Each package starts at `0.0.0` and gets a `minor` changeset, like the v0.1 packages did.

### Tailwind CSS v4: a CSS file with `@theme inline`

- `@import "@themegraft/tailwind"` (exports `style` condition → `theme.css`). `@theme inline` makes utilities emit `var(--tg-*)` instead of copying values, so scoped themes work and nothing is rebuilt per theme. Names follow the shadcn convention (`bg-primary`, `text-primary-foreground`, `bg-surface`, `text-muted-foreground`, `border-border`); `rounded-sm|md|lg`, `shadow-sm|md|lg`, `font-sans|heading|mono`, `text-sm|base|md|lg|xl|2xl` take the theme's scale; the spacing scale is `*-tg-1` … `*-tg-8`.
- `dark:` is redefined to follow `data-tg-mode="dark"` (the resolved mode, so `system` works) instead of the OS preference.
- Tailwind v3 is not supported (its config is JavaScript and cannot read the CSS-first theme).

### Angular Material: a CSS file that replaces `mat.theme()`

- Since v19 Material components read `--mat-sys-*` with no Sass needed at runtime. `material.css` defines every system token that `mat.theme()` emits (a unit test compiles `mat.theme()` with the installed Material and fails on any missing name) from `--tg-*`, using `color-mix()` for container tints.
- It is declared on `:root, [data-tg-theme]`, so scoped themes restyle Material components inside the scope.
- One deliberate choice beyond the system tokens: M3 buttons are pills; ThemeGraft sets the five button shapes and the button toggle to `--tg-radius-md` so buttons match the theme's controls. `corner-full` stays round.
- Peer range `@angular/material` `^21 || ^22`, the majors the tests cover: the unit test runs against Material 22, the example and its e2e run Material 21. Material 20 shares the token names (stable since v19) but is not tested, so it is outside the range until it is.

### PrimeNG: a preset on top of Aura

- `ThemeGraftPreset` (`withThemeGraft(Aura)`) overrides PrimeUIX primitive and semantic tokens with `var(--tg-*)` strings and builds 50–950 palettes for primary, red (danger), green (success) and orange/yellow/amber (warning) with `color-mix()`. Info and help keep Aura's colors (the contract has no such tokens).
- PrimeUIX reads palettes as an absolute light-to-dark ramp. The ends of each ramp are `light-dark(background, foreground)` and the reverse, which follow the `color-scheme` every ThemeGraft theme sets per mode, so the ramp stays light-to-dark in both modes.
- `@primeuix/themes` 2 (PrimeNG 20, 21) keeps colors in `semantic.colorScheme.light/dark`; 3 (PrimeNG 22) keeps them in `semantic` with `light-dark()`. `themeGraftTokens(base)` returns the shape the base preset uses. `THEMEGRAFT_DARK_MODE_SELECTOR` (`[data-tg-mode="dark"]`) makes PrimeNG's dark tokens follow the ThemeGraft mode.
- PrimeNG declares its variables on `:root` only, so a scoped ThemeGraft theme does not reach PrimeNG components inside the scope. Documented as a limit.

### Licenses: PrimeNG 22 is not MIT

PrimeNG 22, `@primeuix/themes` 3 and their dependencies use the commercial "PrimeUI License" (a Community License is free for small organizations and non-commercial open source, but needs a license key; without one PrimeNG shows an "Invalid PrimeUI License" banner). PrimeNG 21 and `@primeuix/themes` 2 are MIT. Therefore:

- `@themegraft/primeng` ships only MIT code: it imports `@primeuix/themes` as a peer (`^2.0.3`) and bundles nothing from it.
- The repository installs only the MIT versions: the example runs Angular 21 + PrimeNG 21, and unit tests use `@primeuix/themes` 2. `@primeuix/themes` 3 was only checked once by generating its CSS outside the repository, so it is outside the peer range (`^2.0.3`) until it is tested.

Peer ranges across the three packages follow ADR 0006: a version is in the range only if a test or the example covers it (Tailwind `^4.3.5`, Material `^21 || ^22`, `@primeuix/themes` `^2.0.3`).

### Examples and proof

- `examples/tailwind` (Vite, stock utilities only) and `examples/angular-libraries` (Angular 21, routes `#/material` and `#/primeng`, stock components only). The Angular example drives `@themegraft/core/runtime` directly: a workspace link to `@themegraft/angular` would resolve its Angular 22 dev dependency and load two Angular copies.
- e2e projects `tailwind` and `libraries` compare computed styles of real library elements (button background, text color, radius, font, card surface, field border) with what the `--tg-*` token resolves to, before and after switching theme and mode, without a reload; plus scoped themes for Tailwind and Material.

## Alternatives

- Generate per-theme library themes (Sass `mat.theme()` per theme, PrimeUIX presets per theme): exact palettes, but a build per theme and no live switching of generated themes.
- One `@themegraft/integrations` package: one install, but Tailwind users would pull Angular peers and vice versa.
- Make PrimeNG follow scoped themes by re-declaring `--p-*` on `[data-tg-theme]`: duplicates PrimeNG's generated CSS and breaks when PrimeNG changes it.

## Consequences

- Fidelity depends on the contract: libraries have more roles than ThemeGraft has tokens, so containers, outlines and surface steps are derived with `color-mix()`. A future contract version can add tokens and the mappings will pick them up.
- `color-mix()` and `light-dark()` need evergreen browsers (Chrome 123+, Safari 17.5+, Firefox 120+), within ADR 0006.
- New library majors that rename tokens need a mapping update; the Material unit test catches renamed system tokens.
