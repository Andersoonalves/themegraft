import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

// Runs against the built playground on `vite preview` (port 4177), whose /api/extract
// middleware reads the local fixture pages served on 4176 (see playwright.config.ts).
const fixture = (name: string) =>
  fileURLToPath(new URL(`../packages/extract/fixtures/${name}`, import.meta.url));
const token = (page: Page, name: string) =>
  page
    .locator('#gallery')
    .evaluate((el, n) => getComputedStyle(el).getPropertyValue(n).trim(), name);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  // The controls column folds its sections; open them all.
  await page.evaluate(() => {
    for (const d of document.querySelectorAll<HTMLDetailsElement>('details.pg-sec')) d.open = true;
  });
  await expect(page.getByTestId('validation')).toContainText('Valid theme "minimal"');
});

test('generates a theme from an image in the browser and previews it', async ({ page }) => {
  await page.getByTestId('image-input').setInputFiles(fixture('mockup.png'));
  const result = page.getByTestId('generate-result');
  await expect(result).toContainText('Generated "mockup", previewing on the gallery.');
  // The mockup's violet button becomes the primary colour, live on the gallery.
  await expect(result.getByRole('listitem').filter({ hasText: 'primary' })).toContainText(
    '#7c3aed',
  );
  await expect.poll(() => token(page, '--tg-color-primary')).toBe('#7c3aed');
  await expect(page.getByTestId('validation')).toContainText('Valid theme "mockup"');
  await expect(page.getByTestId('theme-json')).toHaveValue(/"tags": \[\s*"extracted"/);
  await expect(result).toContainText('contrast fix');

  // The report table opens, and both downloads carry the generated theme.
  await result.getByText('Full report').click();
  await expect(result.getByRole('table')).toContainText('color.primary');
  const json = page.waitForEvent('download');
  await page.getByTestId('download-generated-json').click();
  const theme = JSON.parse(readFileSync(await (await json).path(), 'utf8'));
  expect(theme.color.primary.$value).toBe('#7c3aed');
  const css = page.waitForEvent('download');
  await page.getByTestId('download-generated-css').click();
  expect((await css).suggestedFilename()).toBe('mockup.css');
  expect(readFileSync(await (await css).path(), 'utf8')).toContain('--tg-color-primary: #7c3aed');
});

test('generates a theme from a website through the local server', async ({ page }) => {
  await page.getByTestId('url-input').fill('http://127.0.0.1:4176/acme.html');
  await page.getByTestId('url-submit').click();
  const result = page.getByTestId('generate-result');
  await expect(result).toContainText('Generated "Acme Clinic"', { timeout: 60_000 });
  await expect(result.getByRole('listitem').filter({ hasText: 'primary' })).toContainText(
    '#0f766e',
  );
  await expect.poll(() => token(page, '--tg-color-primary')).toBe('#0f766e');
  await expect(page.getByTestId('validation')).toContainText('Valid theme "acme-clinic"');
});

test('reports bad addresses and pages that cannot be read', async ({ page }) => {
  const result = page.getByTestId('generate-result');
  await page.getByTestId('url-input').fill('example.com');
  await page.getByTestId('url-submit').click();
  await expect(result).toContainText('Enter a full http:// or https:// address.');
  await expect(page.getByTestId('url-input')).toHaveAttribute('aria-invalid', 'true');

  await page.getByTestId('url-input').fill('http://127.0.0.1:4176/missing.html');
  await page.getByTestId('url-submit').click();
  await expect(result.locator('.status-error')).toBeVisible({ timeout: 60_000 });
});

test('the extract endpoint refuses cross-site requests', async ({ request }) => {
  const res = await request.post('/api/extract', {
    headers: { 'sec-fetch-site': 'cross-site' },
    data: { url: 'http://127.0.0.1:4176/acme.html' },
  });
  expect(res.status()).toBe(403);
});
