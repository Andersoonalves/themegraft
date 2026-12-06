import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Runs against the built apps/playground (see playwright.config.ts).
const token = (page: Page, selector: string, name: string) =>
  page.locator(selector).evaluate((el, n) => getComputedStyle(el).getPropertyValue(n).trim(), name);

const minimal = JSON.parse(
  readFileSync(new URL('../themes/minimal.json', import.meta.url), 'utf8'),
) as {
  $extensions: { 'dev.themegraft': { id: string; name: string } };
  color: { primary: { $value: string } };
};

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByTestId('state')).toHaveText('minimal / system / light');
  await expect(page.getByTestId('validation')).toContainText('Valid theme "minimal"');
});

test('switches the page theme and mode, gallery included', async ({ page }) => {
  const before = await token(page, '#gallery', '--tg-color-primary');
  const midnight = page.getByTestId('theme-select').getByRole('radio', { name: 'Midnight' });
  await midnight.check();
  await expect(midnight).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'midnight');
  expect(await token(page, '#gallery', '--tg-color-primary')).not.toBe(before);
  await expect(page.getByTestId('preview-label')).toHaveText('Page theme: midnight');
  // The editor follows the selected theme while it has no edits.
  await expect(page.getByTestId('theme-json')).toHaveValue(/"id": "midnight"/);

  await page.getByTestId('mode-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-tg-mode', 'dark');
  await expect(page.getByTestId('mode-dark')).toHaveAttribute('aria-pressed', 'true');
});

test('invalid JSON and invalid themes show readable errors and disable export', async ({
  page,
}) => {
  const editor = page.getByTestId('theme-json');
  await editor.fill('{ "color": ');
  await expect(page.getByTestId('validation')).toContainText('Not valid JSON');
  await expect(editor).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('download-css')).toBeDisabled();

  const broken = structuredClone(minimal);
  broken.color.primary.$value = '{color.nope}';
  await editor.fill(JSON.stringify(broken));
  const validation = page.getByTestId('validation');
  await expect(validation).toContainText('1 error: fix them to preview.');
  await expect(validation).toContainText(
    'UNRESOLVED_REFERENCE at color.primary Reference "{color.nope}" does not match any token.',
  );
  await expect(page.locator('#gallery')).not.toHaveAttribute('data-tg-theme');
});

test('a valid edited theme previews live on the gallery only', async ({ page }) => {
  const pagePrimary = await token(page, 'body', '--tg-color-primary');
  const edited = structuredClone(minimal);
  edited.$extensions['dev.themegraft'].id = 'my-brand';
  edited.color.primary.$value = '#7c3aed';
  await page.getByTestId('theme-json').fill(JSON.stringify(edited, null, 2));

  await expect(page.getByTestId('validation')).toContainText(
    'Valid theme "my-brand", previewing on the gallery.',
  );
  await expect(page.getByTestId('preview-label')).toHaveText('Editor preview: my-brand');
  await expect(page.locator('#gallery')).toHaveAttribute('data-tg-theme', 'playground-preview');
  await expect.poll(() => token(page, '#gallery', '--tg-color-primary')).toBe('#7c3aed');
  expect(await token(page, 'body', '--tg-color-primary')).toBe(pagePrimary);

  // The preview follows the page mode, and can be stopped.
  await page.getByTestId('mode-dark').click();
  await expect(page.locator('#gallery')).toHaveAttribute('data-tg-mode', 'dark');
  await page.getByTestId('stop-preview').click();
  await expect(page.locator('#gallery')).not.toHaveAttribute('data-tg-theme');
  await expect(page.getByTestId('preview-label')).toHaveText('Page theme: minimal');
});

test('exports the compiled CSS of the edited theme', async ({ page }) => {
  const edited = structuredClone(minimal);
  edited.$extensions['dev.themegraft'].id = 'my-brand';
  edited.color.primary.$value = '#7c3aed';
  await page.getByTestId('theme-json').fill(JSON.stringify(edited));
  await expect(page.getByTestId('download-css')).toBeEnabled();
  await expect(page.getByTestId('validation')).toContainText('Valid theme "my-brand"');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('download-css').click(),
  ]);
  expect(download.suggestedFilename()).toBe('my-brand.css');
  const css = readFileSync((await download.path())!, 'utf8');
  expect(css).toContain('[data-tg-theme="my-brand"] {');
  expect(css).toContain('--tg-color-primary: #7c3aed;');
  expect(css).toContain('[data-tg-theme="my-brand"][data-tg-mode="dark"] {');
  expect(css).not.toContain('playground-preview');
});

test('the theme picker previews each theme and works with the keyboard', async ({ page }) => {
  const picker = page.getByTestId('theme-select');
  const radios = picker.getByRole('radio');
  await expect(radios).toHaveCount(6);
  // Each card is scoped to its own theme, so its swatches show that theme's colors.
  const ember = picker.locator('label', { has: page.getByRole('radio', { name: 'Ember' }) });
  await expect(ember).toHaveAttribute('data-tg-theme', 'ember');
  expect(await token(page, 'html', '--tg-color-primary')).not.toBe(
    await ember.evaluate((el) =>
      getComputedStyle(el).getPropertyValue('--tg-color-primary').trim(),
    ),
  );

  await picker.getByRole('radio', { name: 'Minimal' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(picker.getByRole('radio', { name: 'Enterprise' })).toBeChecked();
  await expect(page.getByTestId('state')).toHaveText('enterprise / system / light');
});

test('works with the keyboard: skip link and visible focus', async ({ page }) => {
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to the theme editor' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#editor$/);
  await page.getByTestId('theme-json').focus();
  const outline = await page
    .getByTestId('theme-json')
    .evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('without the local server, the website field explains how to use the CLI', async ({
  page,
}) => {
  await page.getByTestId('url-input').fill('https://example.com');
  await page.getByTestId('url-submit').click();
  const result = page.getByTestId('generate-result');
  await expect(result).toContainText('Reading websites needs the local playground server.');
  await expect(result).toContainText('npx themegraft extract https://example.com -o theme.json');
});
