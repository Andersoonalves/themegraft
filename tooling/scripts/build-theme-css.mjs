// Compiles themes/*.json to static CSS (one file per theme) and optionally writes the anti-flash
// snippet, using the public API of @themegraft/core (build it first: `pnpm --filter @themegraft/core build`).
//
//   node tooling/scripts/build-theme-css.mjs [--out dir] [--snippet file]
//                                            [--default-theme id] [--default-mode light|dark|system]
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { axesCss, compileCss, resolveTheme, validateTheme } from '@themegraft/core';
import { antiFlashSnippet } from '@themegraft/core/snippet';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const args = { out: 'dist-themes', defaultMode: 'system' };
  const names = {
    '--out': 'out',
    '--snippet': 'snippet',
    '--default-theme': 'defaultTheme',
    '--default-mode': 'defaultMode',
  };
  for (let i = 0; i < argv.length; i += 2) {
    const key = names[argv[i]];
    if (!key || argv[i + 1] === undefined)
      throw new Error(`Unknown or incomplete option "${argv[i]}".`);
    args[key] = argv[i + 1];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const themesDir = join(root, 'themes');
const files = readdirSync(themesDir)
  .filter((f) => f.endsWith('.json'))
  .sort();
mkdirSync(resolve(args.out), { recursive: true });

const ids = [];
let failed = false;
for (const file of files) {
  const result = validateTheme(JSON.parse(readFileSync(join(themesDir, file), 'utf8')));
  if (!result.ok) {
    failed = true;
    for (const e of result.errors) console.error(`${file}: ${e.code} at ${e.path}: ${e.message}`);
    continue;
  }
  const id = result.theme.$extensions['dev.themegraft'].id;
  writeFileSync(join(resolve(args.out), `${id}.css`), compileCss(resolveTheme(result.theme)));
  ids.push(id);
}
// Customization axes stylesheet (ADR 0021), next to the themes.
writeFileSync(join(resolve(args.out), 'axes.css'), axesCss());
if (failed) process.exit(1);

if (args.snippet) {
  mkdirSync(dirname(resolve(args.snippet)), { recursive: true });
  const defaultTheme = args.defaultTheme ?? ids[0];
  writeFileSync(
    resolve(args.snippet),
    `${antiFlashSnippet({ defaultTheme, defaultMode: args.defaultMode, themes: ids })}\n`,
  );
}
console.log(`Built ${ids.length} theme(s): ${ids.join(', ')} -> ${args.out}`);
