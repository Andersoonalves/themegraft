// Regenerates docs/screenshots/: the playground in every official theme (light and dark) and the
// docs home. Build first: `pnpm build`. Then: `node tooling/scripts/screenshots.mjs`.
// Fonts load from Google Fonts, so run it online for the intended typography.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(root, 'docs/screenshots');
const themes = readdirSync(join(root, 'themes'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5));

const servers = [
  ['apps/playground/dist', 4185],
  ['apps/docs/.vitepress/dist', 4186],
].map(([dir, port]) =>
  spawn(process.execPath, [join(root, 'tooling/scripts/serve-static.mjs'), join(root, dir), port], {
    stdio: 'ignore',
  }),
);
await new Promise((r) => setTimeout(r, 500));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of themes) {
    for (const mode of ['light', 'dark']) {
      await page.addInitScript(
        ([t, m]) => {
          localStorage.setItem('tg:theme', t);
          localStorage.setItem('tg:mode', m);
        },
        [theme, mode],
      );
      await page.goto('http://127.0.0.1:4185/');
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(out, `playground-${theme}-${mode}.png`), fullPage: true });
    }
  }
  const docs = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await docs.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await docs.goto('http://127.0.0.1:4186/');
  await docs.evaluate(() => document.fonts.ready);
  await docs.screenshot({ path: join(out, 'docs-home.png'), fullPage: true });
} finally {
  await browser.close();
  for (const s of servers) s.kill();
}
console.log(`Screenshots written to ${out}`);
