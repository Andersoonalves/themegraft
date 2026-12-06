# Contributing to ThemeGraft

Thanks for helping. ThemeGraft is pre-alpha, so small, focused changes are easiest to review.

## Ground rules

- Be kind: see the [Code of Conduct](CODE_OF_CONDUCT.md).
- Code and documentation are in English.
- Read the relevant [ADRs](docs/adr/README.md) before changing behaviour. If a decision looks wrong, open an issue or a PR with a new ADR that supersedes it; do not deviate silently.
- No new dependency without a short justification (purpose, size, license) in the PR.

## Setup

Requires Node 22.18+ or 24.11+ (see `.nvmrc`; Node 23 is not supported) and pnpm 10.

```sh
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

All of these must pass before you open a PR; CI runs the same commands.

## Workflow

1. Open or pick an issue for anything non-trivial.
2. Branch from `main`; keep PRs small and focused.
3. Write tests next to the source (`*.test.ts`). Fix bugs with a failing test first.
4. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit subjects (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
5. Add a changeset for user-visible changes to a published package: `pnpm changeset`.
6. Fill in the PR template.

## Run the playground and docs locally

```sh
pnpm dev:up      # playground http://localhost:5180/ and docs http://localhost:5181/
pnpm dev:status  # launchd state + HTTP status of both
pnpm dev:down    # stop and unregister both
```

macOS only. The servers run as launchd user agents (`dev.themegraft.playground`, `dev.themegraft.docs`), not as children of your terminal, so closing the terminal (or an agent's pane) does not stop them, and a crash restarts them. They do not start at login. Logs: `~/.themegraft/logs/`. Ports are fixed; `dev:up` fails with a clear message if another process holds one. Why not `nohup`/`setsid`: see [tooling/dev-server/README.md](tooling/dev-server/README.md). On other systems use `pnpm --filter playground dev` and `pnpm --filter docs dev`.

## Project layout

See [docs/architecture.md](docs/architecture.md). Anything that decides what a theme means lives in `@themegraft/core`; adapters stay thin.

## Licensing

By contributing you agree your contribution is licensed under the [MIT License](LICENSE).
