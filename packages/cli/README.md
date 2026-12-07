# @themegraft/cli

The `themegraft` command for [ThemeGraft](https://github.com/Andersoonalves/themegraft). Pre-alpha.

```sh
themegraft extract <url|image> [-o theme.json] [--name <name>] [--dark] [--ai] [--timeout <ms>]
themegraft validate <theme.json>
themegraft build <theme.json> [-o theme.css]
themegraft contrast <theme.json|id>   # WCAG AA of every contract pair; exit 1 if one fails
themegraft themes                     # official theme ids
```

- `extract` builds a theme from an http(s) page or a PNG/JPEG image with [`@themegraft/extract`](https://github.com/Andersoonalves/themegraft/tree/main/packages/extract#readme). With `-o brand.json` it also writes `brand.report.json` (source and confidence of every value) and, for URLs, `brand.png` (the rendered page). `--ai` uses AI vision only when `ANTHROPIC_API_KEY` is set. Reading URLs needs `npx playwright install chromium`.
- `validate` checks a theme and lists each problem with its path and code.
- `build` compiles a valid theme to CSS custom properties (`--tg-*`).

Exit codes: `0` success, `1` the work failed (invalid theme, unreachable page, unsupported image), `2` wrong usage.

Copying another organisation's visual identity can infringe its rights; using the result is your responsibility.

## License

MIT
