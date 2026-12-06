# Changesets

Every user-visible change to a published package needs a changeset:

```sh
pnpm changeset
```

Pick the affected packages, the bump type (patch/minor/major) and write a one-line summary for the changelog. Commit the generated file with your PR. Publishing is manual and gated by the maintainers; see [GOVERNANCE.md](../GOVERNANCE.md).
