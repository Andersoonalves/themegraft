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

test.describe('<tg-theme-picker> (ADR 0018)', () => {
  test('brands the page from one colour and remembers it after a reload', async ({ page }) => {
    const picker = page.getByTestId('theme-picker');
    const hex = picker.getByTestId('tgp-hex');
    await expect(hex).toHaveAccessibleName('Brand colour');
    await hex.fill('#e11d48');
    await hex.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'custom');
    expect(await token(page, 'body', '--tg-color-primary')).toBe('#e11d48');
    await expect(picker.getByRole('radio', { name: 'Custom' })).toBeChecked();
    // The live preview and the editor follow the generated theme.
    expect(await token(page, '#gallery', '--tg-color-primary')).toBe('#e11d48');
    await expect(page.getByTestId('theme-json')).toHaveValue(/"id": "custom"/);

    await page.getByTestId('tgp-color').fill('#0f766e');
    expect(await token(page, 'body', '--tg-color-primary')).toBe('#0f766e');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'custom');
    expect(await token(page, 'body', '--tg-color-primary')).toBe('#0f766e');
    await expect(picker.getByTestId('tgp-hex')).toHaveValue('#0F766E');
    await expect(page.locator('style#tg-custom-theme')).toHaveCount(1);
  });

  test('is keyboard operable and switches theme and mode', async ({ page }) => {
    const picker = page.getByTestId('theme-picker');
    await picker.getByRole('radio', { name: 'Minimal' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'enterprise');
    await expect(picker.getByRole('radio', { name: 'Enterprise' })).toBeChecked();

    await picker.getByRole('radio', { name: 'System' }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(picker.getByRole('radio', { name: 'Dark' })).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-tg-mode', 'dark');
    await expect(page.getByTestId('state')).toHaveText('enterprise / dark / dark');

    // Invalid input is announced and changes nothing.
    const hex = picker.getByTestId('tgp-hex');
    await hex.fill('blue');
    await hex.press('Enter');
    await expect(hex).toHaveAttribute('aria-invalid', 'true');
    await expect(picker.getByText('Use a hex colour such as #6D5EFC.')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'enterprise');
  });
});

test('each official theme has its own personality: fonts, inputs, cards, buttons (ADR 0020)', async ({
  page,
}) => {
  const looks: Record<string, Record<string, string>> = {};
  for (const name of ['Minimal', 'Enterprise', 'Midnight', 'Ember', 'Prism', 'Grove']) {
    await page.getByTestId('theme-select').getByRole('radio', { name }).check();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', name.toLowerCase());
    looks[name] = await page.locator('#gallery').evaluate((gallery) => {
      const style = (selector: string) => getComputedStyle(gallery.querySelector(selector)!);
      const [title, input, card, button, th] = [
        '.app-title',
        '.field input',
        '.kpi',
        '.btn-primary',
        'th',
      ].map(style) as CSSStyleDeclaration[];
      return {
        headingFont: title!.fontFamily,
        inputPadding: input!.paddingLeft,
        inputBorder: `${input!.borderTopWidth} ${input!.borderBottomWidth}`,
        inputBackground: input!.backgroundColor,
        cardRadius: card!.borderTopLeftRadius,
        cardShadow: card!.boxShadow,
        buttonRadius: button!.borderTopLeftRadius,
        controlHeight: button!.minHeight,
        labelCase: th!.textTransform,
      };
    });
  }
  const distinct = (key: string) => new Set(Object.values(looks).map((l) => l[key])).size;
  expect(new Set(Object.values(looks).map((l) => JSON.stringify(l))).size).toBe(6);
  expect(distinct('headingFont')).toBe(6);
  expect(distinct('inputBorder')).toBeGreaterThanOrEqual(3); // outlined, filled, underlined
  expect(distinct('inputPadding')).toBeGreaterThanOrEqual(3);
  expect(distinct('cardRadius')).toBeGreaterThanOrEqual(4);
  expect(distinct('cardShadow')).toBeGreaterThanOrEqual(3);
  expect(distinct('buttonRadius')).toBeGreaterThanOrEqual(4);
  expect(distinct('labelCase')).toBe(2);
  // Spot checks against the theme files.
  expect(looks['Prism']!.buttonRadius).toBe('9999px');
  expect(looks['Grove']!.inputBorder).toBe('0px 2px');
  const height = (name: string) => parseFloat(looks[name]!.controlHeight!);
  expect(height('Enterprise')).toBeLessThan(height('Minimal'));
  expect(height('Minimal')).toBeLessThan(height('Ember'));
  expect(looks['Minimal']!.cardShadow).toBe('rgba(0, 0, 0, 0) 0px 0px 0px 0px');
});
