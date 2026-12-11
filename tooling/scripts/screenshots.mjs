// Regenerates docs/screenshots/: the playground (preview on the left, controls on the right) in
// every official theme (light and dark), each preview section, a few customization-axes
// combinations (ADR 0021), the phone layout, the image generator, the drop-in picker (and the
// complete one in pt-BR, ADR 0026) and the docs home. Build first: `pnpm build`. Then: `node tooling/scripts/screenshots.mjs`.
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
  ['examples/vanilla/dist', 4187],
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
          localStorage.setItem('tg:axes', '{}');
        },
        [theme, mode],
      );
      await page.goto('http://127.0.0.1:4185/');
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(out, `playground-${theme}-${mode}.png`) });
    }
  }
  // Same theme, parts changed: the "Customize parts" panel and the live preview it drives.
  const combos = [
    [
      'minimal',
      'light',
      'compact-inverse',
      { density: 'compact', button: 'pill', nav: 'inverse', card: 'elevated' },
    ],
    [
      'ember',
      'light',
      'filled-tinted',
      { button: 'pill', nav: 'tinted', input: 'filled', table: 'striped' },
    ],
    [
      'midnight',
      'dark',
      'sharp-brand',
      { radius: 'sharp', button: 'caps', nav: 'brand', card: 'glass', density: 'spacious' },
    ],
    [
      'enterprise',
      'light',
      'editorial-underlined',
      {
        font: 'editorial',
        input: 'underlined',
        badge: 'caps',
        table: 'headed',
        density: 'compact',
      },
    ],
  ];
  for (const [theme, mode, name, axes] of combos) {
    const shot = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await shot.emulateMedia({ reducedMotion: 'reduce' });
    await shot.addInitScript(
      ([t, m, a]) => {
        localStorage.setItem('tg:theme', t);
        localStorage.setItem('tg:mode', m);
        localStorage.setItem('tg:axes', a);
      },
      [theme, mode, JSON.stringify(axes)],
    );
    await shot.goto('http://127.0.0.1:4185/');
    await shot.evaluate(() => document.fonts.ready);
    // The "Style" looks and "Reading" in view on the right, the preview they drive on the left.
    await shot.evaluate(() =>
      document
        .querySelector('[data-testid="controls-picker"] [data-testid="tgp-style"]')
        .scrollIntoView({ block: 'start' }),
    );
    await shot.screenshot({ path: join(out, `axes-${theme}-${name}.png`) });
    await shot.close();
  }

  // Each preview section (Components, Forms, Data, Type & colour), one theme per section.
  const sections = [
    ['components', 'prism', 'light'],
    ['forms', 'grove', 'light'],
    ['data', 'midnight', 'dark'],
    ['type', 'ember', 'light'],
  ];
  for (const [section, theme, mode] of sections) {
    const shot = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await shot.emulateMedia({ reducedMotion: 'reduce' });
    await shot.addInitScript(
      ([t, m]) => {
        localStorage.setItem('tg:theme', t);
        localStorage.setItem('tg:mode', m);
        localStorage.setItem('tg:axes', '{}');
      },
      [theme, mode],
    );
    await shot.goto('http://127.0.0.1:4185/');
    await shot.evaluate(() => document.fonts.ready);
    await shot.evaluate((id) => document.getElementById(id).scrollIntoView(), `s-${section}`);
    await shot.waitForTimeout(200);
    await shot.screenshot({ path: join(out, `playground-section-${section}.png`) });
    await shot.close();
  }

  // Phone: the preview, then the controls as a bottom sheet.
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await phone.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await phone.goto('http://127.0.0.1:4185/');
  await phone.evaluate(() => document.fonts.ready);
  await phone.screenshot({ path: join(out, 'playground-mobile.png') });
  await phone.getByRole('button', { name: 'Customize' }).click();
  await phone.waitForTimeout(200);
  await phone.screenshot({ path: join(out, 'playground-mobile-controls.png') });
  await phone.close();

  // Generate from an image: the report on the right, the generated theme on the preview.
  const gen = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await gen.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await gen.goto('http://127.0.0.1:4185/#generate');
  await gen.evaluate(() => document.fonts.ready);
  await gen
    .getByTestId('image-input')
    .setInputFiles(join(root, 'packages/extract/fixtures/mockup.png'));
  await gen.getByText('Generated "mockup"').waitFor();
  await gen.evaluate(() => document.getElementById('generate').scrollIntoView());
  await gen.screenshot({ path: join(out, 'playground-generate.png') });
  await gen.close();

  // The drop-in <tg-theme-picker> (ADR 0018), in both modes.
  for (const mode of ['light', 'dark']) {
    const shot = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await shot.emulateMedia({ reducedMotion: 'reduce', colorScheme: mode });
    await shot.goto('http://127.0.0.1:4185/');
    await shot.evaluate(() => document.fonts.ready);
    const card = shot.locator('article', { has: shot.getByTestId('theme-picker') });
    await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: join(out, `personalize-${mode}.png`) });
    await shot.close();
  }

  // The complete picker end users get (ADR 0026), in pt-BR, with "Fine-tune" open.
  const full = await browser.newPage({ viewport: { width: 1440, height: 4200 } });
  await full.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await full.goto('http://127.0.0.1:4187/picker.html');
  await full.evaluate(() => document.fonts.ready);
  await full.getByTestId('tgp-undo').waitFor();
  await full.evaluate(() => {
    for (const d of document.querySelectorAll('[data-testid="tgp-customize"]')) d.open = true;
  });
  await full.getByTestId('picker').screenshot({ path: join(out, 'picker-complete-ptbr.png') });
  await full.close();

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
