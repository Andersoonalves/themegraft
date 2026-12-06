# ADR 0007 — Docs site: VitePress

Status: Accepted (2026-12-05)

## Context

Docs need Markdown, code samples per framework, search, easy static hosting. Candidates: VitePress, Nextra.

## Decision

VitePress in `apps/docs`. Markdown-first, Vue-based but the project does not otherwise use Vue; no React/Next dependency tree; static output deploys anywhere (GitHub Pages later). Project-governance docs stay in `/docs` (plain Markdown for GitHub); `apps/docs` holds user guides (install, authoring, API reference) and links to them.

## Alternatives

- Nextra: requires Next.js; heavier, ties docs to React.
- Docusaurus: heavier than needed.
- Plain README: insufficient for per-framework guides.

## Consequences

- Contributors need no Vue knowledge for content work.
- Live theme demos in docs can be embedded via plain custom elements/HTML + core runtime, not Vue components.
