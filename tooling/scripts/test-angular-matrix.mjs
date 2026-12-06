#!/usr/bin/env node
// Runs typecheck, library build (ng-packagr) and unit tests of packages/angular against several
// Angular majors. Each major is installed in its own scratch directory; the repo is not touched.
// Usage: node tooling/scripts/test-angular-matrix.mjs [--versions 20,21,22] [--dir <scratch>] [--keep]
import { spawnSync } from 'node:child_process';
import {
  readFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
};
const majors = (arg('--versions') ?? '20,21,22').split(',').map((v) => v.trim());
const keep = process.argv.includes('--keep');
const scratch = arg('--dir') ?? mkdtempSync(join(tmpdir(), 'themegraft-ng-'));

const bin = (dir, name) => join(dir, 'node_modules', '.bin', name);
const run = (cmd, args, cwd) =>
  spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' }).status === 0;

if (!existsSync(join(root, 'packages/core/dist/index.js'))) {
  console.error('packages/core/dist is missing: run `pnpm build` first.');
  process.exit(2);
}

function prepare(major) {
  const dir = join(scratch, `ng${major}`);
  rmSync(dir, { recursive: true, force: true });
  const pkg = join(dir, 'packages/angular');
  mkdirSync(pkg, { recursive: true });
  cpSync(join(root, 'tsconfig.base.json'), join(dir, 'tsconfig.base.json'));
  for (const f of [
    'src',
    'ng-package.json',
    'package.json',
    'tsconfig.json',
    'tsconfig.lib.json',
  ]) {
    cpSync(join(root, 'packages/angular', f), join(pkg, f), { recursive: true });
  }
  const ng = (n) => [`@angular/${n}`, `^${major}.0.0`];
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: `themegraft-ng${major}-scratch`,
      private: true,
      type: 'module',
      dependencies: {
        ...Object.fromEntries(
          ['common', 'compiler', 'compiler-cli', 'core', 'platform-browser', 'platform-server'].map(
            ng,
          ),
        ),
        '@themegraft/core': `file:${join(root, 'packages/core')}`,
        'ng-packagr': `^${major}.0.0`,
        rxjs: '^7.8.2',
        tslib: '^2.8.1',
      },
      devDependencies: { '@types/node': '^22.20.7', 'happy-dom': '^21.0.4', vitest: '^5.1.2' },
    }),
  );
  // typescript is left to npm: it resolves the compiler-cli peer range for each Angular major.
  writeFileSync(
    join(pkg, 'vitest.config.ts'),
    "import { defineConfig } from 'vitest/config';\nexport default defineConfig({});\n",
  );
  // Deps live in the scratch root; keep the library manifest out of workspace resolution.
  const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
  delete manifest.dependencies;
  delete manifest.devDependencies;
  delete manifest.peerDependencies;
  writeFileSync(join(pkg, 'package.json'), JSON.stringify(manifest));
  return { dir, pkg };
}

const results = [];
for (const major of majors) {
  console.log(`\n=== Angular ${major}.x ===`);
  const { dir, pkg } = prepare(major);
  const steps = [
    ['install', () => run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts'], dir)],
    [
      'typecheck',
      () => run(bin(dir, 'tsc'), ['-p', 'packages/angular/tsconfig.json', '--noEmit'], dir),
    ],
    [
      'build',
      () => run(bin(dir, 'ng-packagr'), ['-p', 'ng-package.json', '-c', 'tsconfig.lib.json'], pkg),
    ],
    ['test', () => run(bin(dir, 'vitest'), ['run', '--root', pkg], dir)],
  ];
  let failed = null;
  for (const [name, step] of steps) {
    if (!step()) {
      failed = name;
      break;
    }
  }
  const version = JSON.parse(
    readFileSync(join(dir, 'node_modules/@angular/core/package.json'), 'utf8'),
  ).version;
  results.push({ major, version, failed });
}

console.log('\nAngular matrix (typecheck + ng-packagr build + unit tests):');
for (const r of results) {
  console.log(`  Angular ${r.major} (${r.version}): ${r.failed ? `FAIL at ${r.failed}` : 'pass'}`);
}
if (!keep && !arg('--dir')) rmSync(scratch, { recursive: true, force: true });
process.exit(results.every((r) => !r.failed) ? 0 : 1);
