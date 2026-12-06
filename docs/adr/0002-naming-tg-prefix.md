# ADR 0002 — Naming: `--tg-*` variables and `data-tg-*` attributes

Status: Accepted (2026-12-05)

## Context

CSS variables and attributes share a global namespace with the host app. Names must not collide and must be predictable for people and AI.

## Decision

- CSS variable = `--tg-` + token path, segments joined with `-`, camelCase → kebab-case. `color.surfaceForeground` → `--tg-color-surface-foreground`.
- Theme attribute: `data-tg-theme="<id>"`. Mode attribute: `data-tg-mode="light|dark"`. Both on `<html>` for global, or on any element for a scope.
- Compiled CSS sets `color-scheme` per mode.
- Theme ids: lowercase `[a-z0-9-]`.

## Alternatives

- Unprefixed `--primary`, `--background` (daisyUI/shadcn style): collides with host apps.
- Class-based (`.tg-theme-x`): attributes are simpler to query and scope.
- `data-theme`: collides with daisyUI and others.

## Consequences

- Verbose names; apps may alias (`--primary: var(--tg-color-primary)`) in their own CSS, which is the documented bridge to Tailwind/shadcn.
- Prefix is a constant in core; a rename of the project changes one constant plus docs.
