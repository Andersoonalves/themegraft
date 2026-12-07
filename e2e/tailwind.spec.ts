import { expect, test } from '@playwright/test';
import { computed, expectFollows, open, resolved } from './integration-helpers';

// Runs against examples/tailwind: stock Tailwind utilities plus @themegraft/tailwind.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, '/', 'minimal', 'light');
});

test('utilities follow the theme and mode live', async ({ page }) => {
  const primary = page.getByTestId('tw-primary');
  const card = page.getByTestId('tw-card');
  await expectFollows(page, primary, 'background-color', 'var(--tg-color-primary)');
  await expectFollows(page, primary, 'border-radius', 'var(--tg-radius-md)');
  await expectFollows(page, card, 'background-color', 'var(--tg-color-surface)');
  const before = {
    primary: await computed(primary, 'background-color'),
    radius: await computed(primary, 'border-radius'),
    card: await computed(card, 'background-color'),
    font: await computed(page.locator('h1'), 'font-family'),
  };

  await page.getByTestId('theme-select').selectOption('ember');
  await expectFollows(page, primary, 'background-color', 'var(--tg-color-primary)');
  await expectFollows(page, primary, 'border-radius', 'var(--tg-radius-md)');
  expect(await computed(primary, 'background-color')).not.toBe(before.primary);
  expect(await computed(primary, 'border-radius')).not.toBe(before.radius);
  expect(await computed(page.locator('h1'), 'font-family')).not.toBe(before.font);

  await page.getByTestId('mode-dark').click();
  await expectFollows(page, card, 'background-color', 'var(--tg-color-surface)');
  expect(await computed(card, 'background-color')).not.toBe(before.card);
});

test('a scoped element keeps its own theme with the same utilities', async ({ page }) => {
  const scoped = page.getByTestId('scope-primary');
  await expect(page.getByTestId('scope-card')).toHaveAttribute('data-tg-theme', 'enterprise');
  const enterprise = await resolved(
    page,
    'background-color',
    'var(--tg-color-primary)',
    '[data-testid="scope-card"]',
  );
  await page.getByTestId('theme-select').selectOption('ember');
  await expect.poll(() => computed(scoped, 'background-color')).toBe(enterprise);
  expect(await computed(page.getByTestId('tw-primary'), 'background-color')).not.toBe(enterprise);
});
