import { defineConfig } from '@playwright/test';

// examples.spec.ts runs against both examples (built output), so they stay behaviourally
// identical; playground.spec.ts runs against the built playground.
const apps = [
  { name: 'vanilla', dir: 'examples/vanilla/dist', port: 4173, spec: 'examples.spec.ts' },
  { name: 'angular', dir: 'examples/angular/dist', port: 4174, spec: 'examples.spec.ts' },
  { name: 'playground', dir: 'apps/playground/dist', port: 4175, spec: 'playground.spec.ts' },
];

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['list']] : 'list',
  projects: apps.map((app) => ({
    name: app.name,
    testMatch: app.spec,
    use: { baseURL: `http://127.0.0.1:${app.port}`, browserName: 'chromium' as const },
  })),
  webServer: apps.map((app) => ({
    command: `node tooling/scripts/serve-static.mjs ${app.dir} ${app.port}`,
    cwd: '..',
    url: `http://127.0.0.1:${app.port}/`,
    reuseExistingServer: false,
  })),
});
