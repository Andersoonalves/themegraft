import { defineConfig } from '@playwright/test';

// examples.spec.ts runs against both examples (built output), so they stay behaviourally
// identical; playground.spec.ts runs against the built playground; extract.spec.ts reads the
// fixture pages with @themegraft/extract; playground-generate.spec.ts runs against the built
// playground on `vite preview`, whose /api/extract middleware reads the fixture pages;
// tailwind.spec.ts and libraries.spec.ts run against the integration examples (built output);
// picker.spec.ts runs against examples/vanilla/picker.html.
const apps: { name: string; dir: string; port: number; spec: string; command?: string }[] = [
  { name: 'vanilla', dir: 'examples/vanilla/dist', port: 4173, spec: 'examples.spec.ts' },
  { name: 'angular', dir: 'examples/angular/dist', port: 4174, spec: 'examples.spec.ts' },
  { name: 'playground', dir: 'apps/playground/dist', port: 4175, spec: 'playground.spec.ts' },
  // Local pages that @themegraft/extract reads (no internet in tests).
  { name: 'extract', dir: 'packages/extract/fixtures', port: 4176, spec: 'extract.spec.ts' },
  {
    name: 'playground-server',
    dir: 'apps/playground/dist',
    port: 4177,
    spec: 'playground-generate.spec.ts',
    command: 'pnpm --filter playground exec vite preview --port 4177 --strictPort --host 127.0.0.1',
  },
  { name: 'tailwind', dir: 'examples/tailwind/dist', port: 4178, spec: 'tailwind.spec.ts' },
  {
    name: 'libraries',
    dir: 'examples/angular-libraries/dist',
    port: 4179,
    spec: 'libraries.spec.ts',
  },
  // The complete <tg-theme-picker> (ADR 0025) on its own test page of the vanilla example.
  { name: 'picker', dir: 'examples/vanilla/dist', port: 4180, spec: 'picker.spec.ts' },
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
    command: app.command ?? `node tooling/scripts/serve-static.mjs ${app.dir} ${app.port}`,
    cwd: '..',
    url: `http://127.0.0.1:${app.port}/`,
    reuseExistingServer: false,
  })),
});
