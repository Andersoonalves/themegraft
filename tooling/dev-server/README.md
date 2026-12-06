# Dev servers under launchd

`pnpm dev:up | dev:down | dev:status` (script: `tooling/scripts/dev-servers.mjs`) run the
playground (http://localhost:5180/) and the docs (http://localhost:5181/) as launchd user agents
`dev.themegraft.playground` and `dev.themegraft.docs` (macOS only).

## Why not `nohup` / `setsid`

A background job started from a terminal gets PPID 1 once the shell exits, but it keeps the
terminal's **process group** (`ps -o pid,ppid,pgid`). Tools that close a terminal kill that group
or the whole tree, so the servers die with it. macOS also ships no `setsid` binary. launchd starts
the job from PID 1, in its own session and group, so nothing a terminal does can reach it.

## Behaviour

- Plists are generated in `~/.themegraft/launchd/` (not `~/Library/LaunchAgents`), so nothing
  starts at login or boot; `dev:up` registers them with `launchctl bootstrap gui/<uid>`.
- `KeepAlive` restarts a server within ~5 s if it exits or is killed.
- Ports are fixed (`--strictPort`); `dev:up` refuses with a clear message if another process
  holds 5180/5181.
- Logs: `~/.themegraft/logs/playground.log` and `docs.log`.
- The Node that runs `dev:up` is put first on the jobs' `PATH` (use Node 22.18+/24.11+).
