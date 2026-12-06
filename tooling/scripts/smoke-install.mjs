// Packs @themegraft/core and @themegraft/angular, installs the tarballs into a fresh project
// with npm and checks they resolve and work there (roadmap criterion 13). Run after `pnpm build`.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const dir = mkdtempSync(join(tmpdir(), 'tg-smoke-'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

// Runs inside the fresh project: only the installed tarballs are visible from there.
const check = `
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileCss, resolveTheme, validateTheme } from '@themegraft/core';
import { createRuntime } from '@themegraft/core/runtime';
import { antiFlashSnippet } from '@themegraft/core/snippet';
import schema from '@themegraft/core/schema.json' with { type: 'json' };

const fail = (msg) => { console.error('FAIL: ' + msg); process.exit(1); };
const theme = JSON.parse(readFileSync('minimal.json', 'utf8'));
if (!validateTheme(theme, { strict: true }).ok) fail('minimal theme does not validate');
if (!compileCss(resolveTheme(theme)).includes('--tg-color-primary:')) fail('compileCss output');
if (createRuntime({ defaultTheme: 'minimal' }).getTheme() !== 'minimal') fail('runtime');
if (!antiFlashSnippet({ defaultTheme: 'minimal' }).includes('data-tg-theme')) fail('snippet');
if (!schema.title?.startsWith('ThemeGraft')) fail('schema.json');
for (const pkg of ['@themegraft/core', '@themegraft/angular']) {
  const dir = fileURLToPath(new URL('./node_modules/' + pkg + '/', import.meta.url));
  const manifest = JSON.parse(readFileSync(dir + 'package.json', 'utf8'));
  if (JSON.stringify(manifest).includes('workspace:')) fail(pkg + ' still has a workspace: range');
  if (manifest.sideEffects !== false) fail(pkg + ' is not sideEffects: false');
  if (!existsSync(dir + manifest.exports['.'].types)) fail(pkg + ' types are missing');
}
// Resolving (not evaluating) the Angular entry checks its exports without an Angular app.
import.meta.resolve('@themegraft/angular');
console.log('OK: @themegraft/core and @themegraft/angular install and work from their tarballs.');
`;

try {
  for (const pkg of ['core', 'angular']) {
    run('pnpm', ['pack', '--pack-destination', dir], join(root, 'packages', pkg));
  }
  const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz'));
  writeFileSync(join(dir, 'package.json'), '{ "name": "tg-smoke", "private": true }\n');
  // Peers (Angular) are left out: the check does not run Angular code.
  run(
    'npm',
    ['install', '--no-audit', '--no-fund', '--legacy-peer-deps', ...tarballs.map((f) => `./${f}`)],
    dir,
  );
  cpSync(join(root, 'themes/minimal.json'), join(dir, 'minimal.json'));
  writeFileSync(join(dir, 'check.mjs'), check);
  run('node', ['check.mjs'], dir);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
