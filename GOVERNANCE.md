# Governance

ThemeGraft is a small project with a lightweight, transparent governance model. It will evolve as the contributor base grows.

## Roles

- **Contributors**: anyone who opens issues, PRs, docs or reviews. All contributors follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- **Maintainers**: review and merge PRs, triage issues, cut releases, and uphold the [ADRs](docs/adr/README.md). Currently the project owner is the sole maintainer: the repository owner on GitHub. Maintainers are reachable privately through their GitHub profiles; this file lists them and is updated when that changes. No email address is published.

## How decisions are made

- Day-to-day changes: a PR with at least one maintainer approval.
- Significant decisions (public API, file format, naming, tooling, supported versions): an **ADR** in `docs/adr/`, proposed via PR and accepted by maintainers after discussion. Changing a decision means adding a new ADR that supersedes the old one.
- Disagreements: aim for consensus; if none, the maintainers decide and record the reasoning in the ADR or PR.

## Releases

Versioning and changelogs use [Changesets](https://github.com/changesets/changesets). Publishing is manual and requires a maintainer; no release happens without the owner's explicit go-ahead.

## Becoming a maintainer

Contributors with a sustained record of quality contributions and reviews may be invited by the existing maintainers, or may ask to be considered by opening an issue. Adding a maintainer is recorded by a PR updating this file. Maintainers who are inactive for a long period may be moved to emeritus status the same way.

## Changes to this document

Via PR, approved by the maintainers.
