// Packs every published @themegraft/* package, installs the tarballs into a fresh project
// with npm and checks they resolve and work there (roadmap criterion 13). Run after `pnpm build`.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../..');
const dir = mkdtempSync(join(tmpdir(), 'tg-smoke-'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

const PACKAGES = ['core', 'angular', 'extract', 'cli', 'mcp', 'tailwind', 'material', 'primeng'];

// Runs inside the fresh project: only the installed tarballs are visible from there.
const check = `
const PACKAGES = ${JSON.stringify(PACKAGES)};
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileCss, resolveTheme, validateTheme } from '@themegraft/core';
import { createRuntime } from '@themegraft/core/runtime';
import { antiFlashSnippet } from '@themegraft/core/snippet';
import schema from '@themegraft/core/schema.json' with { type: 'json' };
import { themeFromColor } from '@themegraft/core/personalize';
import { createSettings, decodeSettings } from '@themegraft/core/settings';
// The picker entry must import on a server (no HTMLElement, no customElements).
await import('@themegraft/core/picker');

const fail = (msg) => { console.error('FAIL: ' + msg); process.exit(1); };
const theme = JSON.parse(readFileSync('minimal.json', 'utf8'));
if (!validateTheme(theme, { strict: true }).ok) fail('minimal theme does not validate');
if (!compileCss(resolveTheme(theme)).includes('--tg-color-primary:')) fail('compileCss output');
if (createRuntime({ defaultTheme: 'minimal' }).getTheme() !== 'minimal') fail('runtime');
if (!antiFlashSnippet({ defaultTheme: 'minimal' }).includes('data-tg-theme')) fail('snippet');
if (themeFromColor('#6d5efc').$extensions['dev.themegraft'].id !== 'custom') fail('themeFromColor');
if (!schema.title?.startsWith('ThemeGraft')) fail('schema.json');
const axesCss = readFileSync(fileURLToPath(import.meta.resolve('@themegraft/core/axes.css')), 'utf8');
if (!axesCss.includes('[data-tg-density="compact"]')) fail('axes.css');
const axisRuntime = createRuntime({ defaultTheme: 'minimal', defaultAxes: { button: 'pill' } });
if (axisRuntime.getAxes().button !== 'pill') fail('runtime axes');
const shared = createSettings(axisRuntime).exportSettings();
if (decodeSettings(shared, { themes: ['minimal'] })?.axes?.button !== 'pill') fail('settings code');
for (const pkg of PACKAGES.map((n) => '@themegraft/' + n)) {
  const dir = fileURLToPath(new URL('./node_modules/' + pkg + '/', import.meta.url));
  const manifest = JSON.parse(readFileSync(dir + 'package.json', 'utf8'));
  if (JSON.stringify(manifest).includes('workspace:')) fail(pkg + ' still has a workspace: range');
  // Only core's picker entry (defines a custom element) and its axes stylesheet (imported for
  // its rules) have side effects; everything else is pure.
  const pure = manifest.sideEffects === false;
  const pickerOnly =
    pkg === '@themegraft/core' &&
    JSON.stringify(manifest.sideEffects) ===
      JSON.stringify(['./dist/picker.js', './dist/axes.css']);
  if (!pure && !pickerOnly) fail(pkg + ' is not sideEffects: false');
  if (manifest.private) fail(pkg + ' is still private');
  for (const f of ['LICENSE', 'README.md']) if (!existsSync(dir + f)) fail(pkg + ' lacks ' + f);
  // CSS-only packages (tailwind, material) export a stylesheet instead of types.
  const entry = manifest.exports['.'].types ?? manifest.exports['.'].style;
  if (!existsSync(dir + entry)) fail(pkg + ' entry ' + entry + ' is missing');
}
// Resolving (not evaluating) the Angular entry checks its exports without an Angular app.
import.meta.resolve('@themegraft/angular');

// Integrations: Tailwind compiles the package through its "style" export, the Material CSS
// defines system tokens, the PrimeNG preset loads with the MIT @primeuix/themes 2.
const { compile } = await import('@tailwindcss/node');
const tw = await compile('@import "tailwindcss/utilities.css" layer(utilities); @import "@themegraft/tailwind";', {
  base: process.cwd(), onDependency: () => {} });
if (!tw.build(['bg-primary']).includes('var(--tg-color-primary)')) fail('@themegraft/tailwind');
const materialCss = readFileSync(fileURLToPath(import.meta.resolve('@themegraft/material')), 'utf8');
if (!materialCss.includes('--mat-sys-primary: var(--tg-color-primary)')) fail('@themegraft/material');
const { ThemeGraftPreset } = await import('@themegraft/primeng');
if (JSON.stringify(ThemeGraftPreset.semantic).indexOf('var(--tg-color-primary)') < 0) fail('@themegraft/primeng');

// CLI and MCP server run from the installed tarballs, not from the workspace.
const bin = (name) => fileURLToPath(new URL('./node_modules/.bin/' + name, import.meta.url));
const help = spawnSync(bin('themegraft'), ['--help'], { encoding: 'utf8' });
if (help.status !== 0 || !help.stdout.includes('extract')) fail('themegraft --help');
const bad = spawnSync(bin('themegraft'), ['validate', 'minimal.json'], { encoding: 'utf8' });
if (bad.status !== 0) fail('themegraft validate minimal.json: ' + bad.stderr);
const mcp = spawn(bin('themegraft-mcp'), [], { stdio: ['pipe', 'pipe', 'inherit'] });
const request = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {
  protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } } };
mcp.stdin.write(JSON.stringify(request) + '\\n');
const reply = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(''), 15000);
  mcp.stdout.once('data', (d) => { clearTimeout(timer); resolve(String(d)); });
});
mcp.kill();
if (!reply.includes('"serverInfo"')) fail('themegraft-mcp did not answer initialize: ' + reply);
console.log('OK: all ' + PACKAGES.length + ' @themegraft packages install and work from their tarballs.');
`;

try {
  for (const pkg of PACKAGES) {
    run('pnpm', ['pack', '--pack-destination', dir], join(root, 'packages', pkg));
  }
  const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz'));
  // Direct dependencies are the tarballs; "$name" makes the packages' own ^0.1.0 ranges use them too.
  const dependencies = Object.fromEntries(
    tarballs.map((f) => [`@themegraft/${f.replace(/^themegraft-|-\d.*$/g, '')}`, `file:./${f}`]),
  );
  const overrides = Object.fromEntries(Object.keys(dependencies).map((n) => [n, `$${n}`]));
  // Peers the integration checks run (MIT versions; PrimeUIX 3 is under the PrimeUI License).
  Object.assign(dependencies, {
    tailwindcss: '^4.3.5',
    '@tailwindcss/node': '^4.3.5',
    '@primeuix/themes': '^2.0.3',
  });
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'tg-smoke', private: true, dependencies, overrides }) + '\n',
  );
  // Angular peers are left out: the check does not run Angular code.
  run('npm', ['install', '--no-audit', '--no-fund', '--legacy-peer-deps'], dir);
  cpSync(join(root, 'themes/minimal.json'), join(dir, 'minimal.json'));
  writeFileSync(join(dir, 'check.mjs'), check);
  run('node', ['check.mjs'], dir);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
