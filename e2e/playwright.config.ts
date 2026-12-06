import { defineConfig } from '@playwright/test';

// The same spec runs against both examples (built output), so they stay behaviourally identical.
const apps = [
  { name: 'vanilla', dir: 'examples/vanilla/dist', port: 4173 },
  { name: 'angular', dir: 'examples/angular/dist', port: 4174 },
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
    use: { baseURL: `http://127.0.0.1:${app.port}`, browserName: 'chromium' as const },
  })),
  webServer: apps.map((app) => ({
    command: `node tooling/scripts/serve-static.mjs ${app.dir} ${app.port}`,
    cwd: '..',
    url: `http://127.0.0.1:${app.port}/`,
    reuseExistingServer: false,
  })),
});
