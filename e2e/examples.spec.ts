import { expect, test, type Page } from '@playwright/test';

// Runs against examples/vanilla and examples/angular (see playwright.config.ts).
const html = (page: Page, attr: string) => page.locator('html').getAttribute(attr);
const cssVar = (page: Page, selector: string, name: string) =>
  page.evaluate(
    ([s, n]) =>
      getComputedStyle(document.querySelector(s as string) as Element)
        .getPropertyValue(n as string)
        .trim(),
    [selector, name],
  );

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByTestId('state')).toContainText('minimal');
});

test('starts with the default theme, following the system mode', async ({ page }) => {
  expect(await html(page, 'data-tg-theme')).toBe('minimal');
  expect(await html(page, 'data-tg-mode')).toBe('light');
  await expect(page.getByTestId('state')).toHaveText(/minimal \/ system \/ light/);
  await expect(page.getByTestId('mode-system')).toHaveAttribute('aria-pressed', 'true');
});

test('switches theme and mode without reloading the page', async ({ page }) => {
  await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true));
  // Token values are read from custom properties: instant, unlike a computed color mid-transition.
  const token = (name: string) => cssVar(page, 'body', name);
  const bgBefore = await token('--tg-color-background');
  const primaryBefore = await token('--tg-color-primary');

  await page.getByTestId('theme-select').selectOption('midnight');
  expect(await html(page, 'data-tg-theme')).toBe('midnight');
  expect(await token('--tg-color-primary')).not.toBe(primaryBefore);

  await page.getByTestId('theme-select').selectOption('minimal');
  await page.getByTestId('mode-dark').click();
  expect(await html(page, 'data-tg-mode')).toBe('dark');
  expect(await token('--tg-color-background')).not.toBe(bgBefore);
  await expect(page.getByTestId('state')).toHaveText(/minimal \/ dark \/ dark/);
  await expect(page.getByTestId('mode-dark')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('mode-light').click();
  expect(await token('--tg-color-background')).toBe(bgBefore);
  expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(true);
});

test('keeps the choice after a reload', async ({ page }) => {
  await page.getByTestId('theme-select').selectOption('enterprise');
  await page.getByTestId('mode-dark').click();
  await page.reload();
  await expect(page.getByTestId('state')).toHaveText(/enterprise \/ dark \/ dark/);
  expect(await html(page, 'data-tg-theme')).toBe('enterprise');
  expect(await html(page, 'data-tg-mode')).toBe('dark');
  await expect(page.getByTestId('theme-select')).toHaveValue('enterprise');
  expect(await page.evaluate(() => localStorage.getItem('tg:theme'))).toBe('enterprise');
});

test('follows the system color scheme live while the mode is "system"', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => html(page, 'data-tg-mode')).toBe('dark');
  await expect(page.getByTestId('state')).toHaveText(/minimal \/ system \/ dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => html(page, 'data-tg-mode')).toBe('light');

  // An explicit choice wins over the system preference.
  await page.getByTestId('mode-light').click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(100);
  expect(await html(page, 'data-tg-mode')).toBe('light');
});

test('a scoped element keeps its own theme while the page changes', async ({ page }) => {
  const scope = page.getByTestId('scope-card');
  await expect(scope).toHaveAttribute('data-tg-theme', 'enterprise');
  const scopePrimary = await cssVar(page, '[data-testid="scope-card"]', '--tg-color-primary');
  const pagePrimary = await cssVar(page, 'body', '--tg-color-primary');
  expect(scopePrimary).not.toBe('');
  expect(scopePrimary).not.toBe(pagePrimary);

  await page.getByTestId('theme-select').selectOption('midnight');
  await expect(scope).toHaveAttribute('data-tg-theme', 'enterprise');
  expect(await cssVar(page, '[data-testid="scope-card"]', '--tg-color-primary')).toBe(scopePrimary);

  // The scope follows the page mode.
  await page.getByTestId('mode-dark').click();
  await expect(scope).toHaveAttribute('data-tg-mode', 'dark');
  await page.getByTestId('mode-light').click();
  await expect(scope).toHaveAttribute('data-tg-mode', 'light');
});

test('the page content is parsed with the stored theme already set (no flash)', async ({
  page,
}) => {
  await page.evaluate(() => {
    localStorage.setItem('tg:theme', 'midnight');
    localStorage.setItem('tg:mode', 'dark');
  });
  // Snapshot the <html> attributes at the moment the page content (<main> / <app-root>) is first
  // inserted by the parser: this is before any app script can run, i.e. what the first paint sees.
  await page.addInitScript(() => {
    const w = window as unknown as { __atParse?: string };
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) {
          if (w.__atParse === undefined && ['MAIN', 'APP-ROOT'].includes((n as Element).tagName)) {
            const el = document.documentElement;
            w.__atParse = `${el.getAttribute('data-tg-theme')}/${el.getAttribute('data-tg-mode')}`;
          }
        }
      }
    }).observe(document, { subtree: true, childList: true });
  });
  await page.reload();
  await expect(page.getByTestId('state')).toContainText('midnight');
  expect(await page.evaluate(() => (window as unknown as { __atParse?: string }).__atParse)).toBe(
    'midnight/dark',
  );
});
