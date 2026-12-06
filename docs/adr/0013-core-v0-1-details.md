# ADR 0013 — Core v0.1 details: value shorthands, layer merge, default-mode block

Status: Accepted (2026-12-05)

## Context

Implementing `@themegraft/core` (Stage 2) needed choices that ADRs 0001, 0009 and 0011 leave open or state only for the common case.

## Decision

1. **Value shorthands.** DTCG 2025.10 writes colors, dimensions and durations as objects (`{ "colorSpace": "srgb", "components": […] }`, `{ "value": 16, "unit": "px" }`). Core accepts those objects **and** the common string forms: hex colors (`#rgb`, `#rrggbb`, `#rrggbbaa`), `"16px"`/`"1rem"`, `"150ms"`/`"0.2s"`. Official themes use the strings, as `docs/theme-contract.md` does. Only the `srgb` color space is accepted in v0.1.
2. **Layer merge.** Within composition (ADR 0011), a token defined in a higher layer replaces the lower token in every mode: its `$value` fills all modes, then its `mode` values apply. An override given as `{ light?, dark? }` replaces only those modes. `$type` and `$description` carry over from the lower layer when the higher one omits them. An override that names a token the theme does not have is an error.
3. **Default-mode block.** ADR 0011 shows the light block as the base. Generalised: the base `[data-tg-theme]` block holds every variable for the theme's `defaultMode` (default `light`, else the first declared mode); each other mode gets a `[data-tg-theme][data-tg-mode="…"]` block with only the variables that differ. A dark-first theme (`midnight`) therefore has a dark base and a light block.
4. **Safe strings.** `string` and `fontFamily` values may not contain `; { } < >`, backslash or line breaks, and `version` must be semver, so a theme from an untrusted source cannot break out of the generated CSS. Token and group names are limited to `[A-Za-z0-9_-]`; two paths that map to the same CSS variable are refused.
5. **Extra issue code.** `DEPRECATED_TOKEN` (warning) for tokens with `$deprecated`, as the contract asks.
6. **Standalone official themes.** `minimal`, `enterprise` and `midnight` do not use `extends`, so each can be validated and compiled alone; composition is covered by unit tests.
7. **Runtime API additions.** Besides the plan's methods, the runtime exposes `getResolvedMode()` (what is applied when the choice is `system`); `applyScope(el, id, mode?)` follows the page's resolved mode when `mode` is omitted. `toggleMode()` switches to the opposite of the applied mode and stores an explicit choice.

## Alternatives

- DTCG object forms only: verbose to author by hand; most tools accept the strings.
- Cell-level merge across layers (a base-only child value keeps the parent's dark value): surprising; changing a color in a child would leave a stale dark value.

## Consequences

Validation error hints list both forms. If the DTCG modes/resolver spec stabilises, items 2 and 3 may move to it in a later ADR.
