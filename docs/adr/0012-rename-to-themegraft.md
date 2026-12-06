# ADR 0012 — Rename the project from OpenTheme to ThemeGraft

Status: Accepted (2026-12-05)

## Context

The project started as "OpenTheme". A name check (see `docs/01-verificacao-nome.md`, historical, Portuguese) found the name unusable: the `@opentheme` npm scope, the `opentheme` GitHub organization and the `opentheme.dev` domain are already taken. Publishing under that name would force awkward scopes and cause confusion with an unrelated project. The owner chose **ThemeGraft**, which was found free on npm, GitHub and as a domain, with ThemeBridge as the runner-up.

## Decision

Rename everywhere in code and English docs:

| Old                                    | New                                      |
| -------------------------------------- | ---------------------------------------- |
| OpenTheme                              | ThemeGraft                               |
| `@opentheme/*`                         | `@themegraft/*`                          |
| `--ot-*` CSS variables                 | `--tg-*`                                 |
| `data-ot-theme`, `data-ot-mode`        | `data-tg-theme`, `data-tg-mode`          |
| DTCG extension `dev.opentheme`         | `dev.themegraft`                         |
| `otScope`                              | `tgScope`                                |
| `provideOpenTheme`, `OpenThemeService` | `provideThemeGraft`, `ThemeGraftService` |
| storage keys `ot:theme`, `ot:mode`     | `tg:theme`, `tg:mode`                    |
| `opentheme.dev` (example domain)       | `themegraft.dev`                         |

ADR 0002 is renamed to `0002-naming-tg-prefix.md`; its decision is unchanged apart from the prefix. The two historical records `docs/00-conversa-origem.md` and `docs/01-verificacao-nome.md` are left untouched.

## Alternatives

- ThemeBridge: also free, second choice; "bridge" suggests adapters more than themes.
- Keep OpenTheme with a different scope: rejected, discoverability and trademark-confusion risk.

## Consequences

- The prefix is a single constant in core, so the rename costs one constant plus docs (as ADR 0002 anticipated).
- Nothing was published under the old name, so no deprecation or migration path is needed.
- Registering the npm scope, GitHub organization and domain still requires the owner's go-ahead and is not done here.
