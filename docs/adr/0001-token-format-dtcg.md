# ADR 0001 — Token format: DTCG 2025.10 with `$extensions["dev.themegraft"]`

Status: Accepted (2026-12-05)

## Context

Themes must be serializable, validated, tool-friendly and readable by AI. The origin spec proposed a custom JSON shape (`tokens.primitive/semantic/components`, `typography`, `effects`, …).

## Decision

Themes are W3C Design Tokens Community Group (DTCG) format 2025.10 files (`$type`, `$value`, `{alias}` references, `$description`, `$deprecated`). ThemeGraft-specific data goes in `$extensions["dev.themegraft"]`:

- root: `contract`, `id`, `name`, `version`, `license`, `author`, `tags`, `modes`, `defaultMode`, `extends`;
- per token: `mode: { <modeName>: value }` for mode-specific values.

Primitive / semantic / component levels are a naming convention (top-level groups such as `color.blue.600`, `color.primary`, `component.card.background`), not separate JSON sections. Zod is the source of the validator; a JSON Schema is emitted from it at build time.

## Alternatives

- Custom JSON structure from the origin spec: more to document, no existing tooling, locks out Style Dictionary/Figma plugins.
- Style Dictionary-native format: close to DTCG but tool-specific.
- CSS files as source: loses validation and cross-framework meaning.

## Consequences

- Existing DTCG tools can read themes (extensions are ignored by them).
- Mode handling is ours until the DTCG resolver/modes spec stabilizes; we may migrate then.
- Only a subset of DTCG types is supported in v0.1 (color, dimension, fontFamily, fontWeight, duration, cubicBezier, number, shadow, string for extras); others are rejected with a clear error.
