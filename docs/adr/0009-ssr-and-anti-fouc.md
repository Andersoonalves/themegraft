# ADR 0009 — SSR safety and anti-FOUC

Status: Accepted (2026-12-05)

## Context

A theme switcher that reads `localStorage` after hydration causes a flash of the wrong theme and hydration mismatches.

## Decision

1. All theme CSS is static and always present; selecting a theme is only an attribute (`data-tg-theme`, `data-tg-mode`). No JS-generated styles in the default path.
2. Core's main entry touches no browser global at import or call time. DOM/storage/matchMedia are accessed only through `./runtime`, behind an injected environment (`document`, `storage`, `matchMedia`) so it can be tested and no-ops safely on the server.
3. `@themegraft/core/snippet` exports a tiny (<1 KB) inline script string. Placed in `<head>`, it reads the stored choice (and `prefers-color-scheme` for `system`) and sets attributes on `<html>` before first paint.
4. When the server cannot know the choice, it renders the default theme/mode; the snippet corrects it pre-paint. If the server knows (cookie), it may render the attributes directly. Angular adapter: initial state is read from `document.documentElement` attributes (already set by snippet), never from storage during render, avoiding hydration mismatch.
5. Persistence key: `tg:theme` / `tg:mode` in `localStorage` by default; storage adapter is pluggable (cookie, none, custom).

## Alternatives

- Cookie-only with server render: needs a server; not available for static/SPA apps.
- Hydration-time runtime only: guarantees a flash.

## Consequences

- Apps must paste one snippet (docs and `provideThemeGraft` helper explain it). Without it, there is a possible first-paint flash — documented honestly.
- CSP: inline script needs a nonce/hash; the snippet is stable so a hash can be published.
