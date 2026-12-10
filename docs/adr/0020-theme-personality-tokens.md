# ADR 0020 — Theme personality: optional typography, density and component tokens

Status: Accepted (2026-12-10). Part of the unpublished 0.2.0. Resolves the open question "exact component token set" of the contract.

## Context

The contract (0.1) covers colour, a type scale, three radii, a space scale, two shadows and motion. Apps had to hard-code everything else: control heights, paddings, border widths, input and card styles, label case. Switching between official themes therefore changed colours and fonts but left every screen with the same shape, and the owner found the themes hard to tell apart. A theme must be able to drive real style differences (filled vs outlined vs underlined inputs, flat vs elevated vs glass cards, pill vs sharp buttons, dense vs airy), while 0.1.0 themes, AI-made themes (`create_theme`) and `themeFromColor` output keep working.

## Decision

### Optional tokens with defaults derived from the required ones

- Core gains `DERIVED_TOKENS` (`@themegraft/core`): 47 tokens in plain groups (`font.*`, `radius.full`, `border.width.*`, `focus.*`, `control.*`, `input.*`, `button.*`, `card.*`, `badge.*`, `table.*`, `nav.*`), each with a `$type` and a default. A default is a literal or an alias of a required token (or of an earlier entry), e.g. `input.radius` → `{radius.md}`, `card.background` → `{color.surface}`. Defaults reproduce the look the playground had before (outlined inputs, bordered cards, uppercase table headers), so an old theme renders as it did.
- `resolveTheme` adds the default of every personality token a **contract-complete** theme leaves out, after `extends` and before overrides, so overrides can target them and aliases resolve per mode. Incomplete themes get nothing added: partial overrides, fragments and test fixtures compile exactly as written.
- Validation: a theme that sets a personality token with another `$type`, or a text transform outside `none | uppercase | lowercase | capitalize`, gets `INVALID_TYPE` (a warning; an error with `strict`). No new error for existing themes, so the contract stays `0.1` (adding optional tokens is a minor change, contract §5).
- Styles are token combinations, not keywords (contract §2a): underlined input = `input.borderWidth: 0px` + `input.borderBottomWidth: 2px`; glass card = translucent `card.background` + `card.blur`. Keywords like `input.style: filled` would force every app to implement each variant; values work in any CSS as is.
- Group names are top-level (`card.radius` → `--tg-card-radius`), not `component.card.*`, to keep variables short for hand-written CSS.

### Every producer fills them

- Official themes set all of them explicitly, each with its own identity (contract §6). Enterprise tightens its radii to 2/3/4px; Ember's `radius.lg` grows to 14px and Prism's to 24px. Theme versions get a minor bump.
- `themeFromColor` (browser-safe, no resolver) carries Minimal's personality in its table; colour-typed ones (`input.background`, `nav.activeBackground`…) take the generated palette. A test keeps it equal to Minimal for every non-colour token.
- AI authoring: `create_theme` lists the tokens with their defaults and recipes; `patchTheme` types a new personality token by its contract type (`button.fontWeight: 700` is a `fontWeight`, not a `number`).
- Extraction keeps reading colours, fonts, radii and shadows; the rest comes from the defaults.

### Fonts stay data

Themes name OFL families with system fallbacks; nothing is bundled in core. The playground and examples load them (Google Fonts today, self-hosting recommended for apps), as before.

### Consumers

- The playground reads the new variables for buttons, inputs, search, cards, KPI figures, badges, tables, navigation, labels and focus, and the theme picker cards show each theme's button and input shape.
- `@themegraft/tailwind`: `rounded-button|input|card|badge`, `shadow-button|card|input`, `bg-card`, `bg-input`, `border-input-border`, `h-control`, `px-button`, `p-card`, `leading-heading`, `tracking-label`, `backdrop-blur-card`.
- `@themegraft/material`: button shape, padding, weight, case and tracking; card and outlined/filled form-field shape and colours; heading weights.
- `@themegraft/primeng`: form field background, border, text, radius and padding; focus ring width and offset; card background, radius, shadow and padding; button radius, padding and weight.
- Every mapping keeps a fallback to a required token, so a theme compiled by an older core still works.

## Alternatives

- Make the tokens required (contract 0.2): one source of truth, but every existing and generated theme would fail level 1.
- Leave defaults to apps (`var(--tg-input-radius, var(--tg-radius-md))` everywhere): no core change, but each app repeats the defaults and they drift.
- DTCG composite types (`typography`, `border`): fewer tokens, but the compiler would need to split them into several variables, and not every tool supports them yet.

## Consequences

- Compiled CSS of a complete theme grows by about 50 variables (~2 KB unminified).
- Personality tokens are part of the contract surface: renaming one later is a breaking change.
- The playground no longer needs fallbacks for these tokens; e2e checks that computed font family, input padding and border, card radius and shadow differ between themes.
