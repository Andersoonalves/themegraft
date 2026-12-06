// Launcher used by the launchd jobs: build theme CSS, then run the dev server in this process.
// Plain node (no /bin/sh): launchd jobs cannot exec shell scripts under ~/Documents (macOS TCC).
// Usage: node run.mjs playground|docs
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const targets = {
  playground: { dir: 'apps/playground', bin: 'vite/bin/vite.js', args: ['--port', '5180'] },
  docs: { dir: 'apps/docs', bin: 'vitepress/bin/vitepress.js', args: ['dev', '--port', '5181'] },
};
const t = targets[process.argv[2] ?? ''];
if (!t) throw new Error('Usage: run.mjs playground|docs');

const dir = join(repo, t.dir);
process.chdir(dir);
const built = spawnSync(
  process.execPath,
  [join(repo, 'tooling/scripts/build-theme-css.mjs'), '--out', 'public/themegraft/themes'],
  { stdio: 'inherit' },
);
if (built.status !== 0) process.exit(built.status ?? 1);

process.argv = [
  process.execPath,
  join(dir, 'node_modules', t.bin),
  ...t.args,
  '--host',
  '127.0.0.1',
  '--strictPort',
];
await import(pathToFileURL(join(dir, 'node_modules', t.bin)).href);
