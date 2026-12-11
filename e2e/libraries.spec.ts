import { expect, test, type Locator, type Page } from '@playwright/test';
import { computed, expectFollows, open } from './integration-helpers';

// Runs against examples/angular-libraries: stock Angular Material and PrimeNG components themed
// by @themegraft/material and @themegraft/primeng. Each check reads the computed style of a real
// library element and compares it with what the ThemeGraft token resolves to.
const libraries: {
  name: string;
  url: string;
  button: (page: Page) => Locator;
  card: (page: Page) => Locator;
  field: (page: Page) => Locator;
}[] = [
  {
    name: 'Angular Material',
    url: '/#/material',
    button: (page) => page.getByTestId('mat-primary'),
    card: (page) => page.getByTestId('mat-card'),
    field: (page) => page.getByTestId('mat-field').locator('.mdc-notched-outline__leading'),
  },
  {
    name: 'PrimeNG',
    url: '/#/primeng',
    button: (page) => page.getByTestId('p-primary').locator('button'),
    card: (page) => page.getByTestId('p-card'),
    field: (page) => page.getByTestId('p-input'),
  },
];

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
});

for (const lib of libraries) {
  test.describe(lib.name, () => {
    test('components take their colors, radius and font from the theme', async ({ page }) => {
      await open(page, lib.url, 'minimal', 'light');
      const button = lib.button(page);
      await expectFollows(page, button, 'background-color', 'var(--tg-color-primary)');
      await expectFollows(page, button, 'color', 'var(--tg-color-primary-foreground)');
      await expectFollows(page, button, 'border-top-left-radius', 'var(--tg-button-radius)');
      await expectFollows(page, button, 'font-family', 'var(--tg-font-family-body)');
      await expectFollows(page, lib.card(page), 'background-color', 'var(--tg-card-background)');
      await expectFollows(page, lib.card(page), 'border-top-left-radius', 'var(--tg-card-radius)');
    });

    test('customization axes reshape buttons without another theme (ADR 0021)', async ({
      page,
    }) => {
      await open(page, lib.url, 'minimal', 'light');
      const button = lib.button(page);
      const before = await computed(button, 'height');
      await page.evaluate(() =>
        localStorage.setItem('tg:axes', JSON.stringify({ button: 'pill', density: 'compact' })),
      );
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'pill');
      await expectFollows(page, button, 'border-top-left-radius', 'var(--tg-radius-full)');
      await expect.poll(() => computed(button, 'height')).not.toBe(before);
      expect(parseFloat(await computed(button, 'height'))).toBeLessThan(parseFloat(before));
      await expectFollows(page, button, 'background-color', 'var(--tg-color-primary)');
    });

    test('switching theme and mode restyles them live', async ({ page }) => {
      await open(page, lib.url, 'minimal', 'light');
      const button = lib.button(page);
      const card = lib.card(page);
      await expectFollows(page, button, 'background-color', 'var(--tg-color-primary)');
      const before = {
        button: await computed(button, 'background-color'),
        radius: await computed(button, 'border-top-left-radius'),
        card: await computed(card, 'background-color'),
        field: await computed(lib.field(page), 'border-top-color'),
      };
      await page.evaluate(() => ((window as unknown as { __kept: boolean }).__kept = true));

      await page.getByTestId('theme-select').selectOption('ember');
      await expectFollows(page, button, 'background-color', 'var(--tg-color-primary)');
      await expectFollows(page, button, 'border-top-left-radius', 'var(--tg-button-radius)');
      expect(await computed(button, 'background-color')).not.toBe(before.button);
      expect(await computed(button, 'border-top-left-radius')).not.toBe(before.radius);

      await page.getByTestId('mode-dark').click();
      await expect(page.locator('html')).toHaveAttribute('data-tg-mode', 'dark');
      await expectFollows(page, card, 'background-color', 'var(--tg-color-surface)');
      await expectFollows(page, button, 'background-color', 'var(--tg-color-primary)');
      expect(await computed(card, 'background-color')).not.toBe(before.card);
      await expect.poll(() => computed(lib.field(page), 'border-top-color')).not.toBe(before.field);
      // Same page instance: nothing reloaded.
      expect(await page.evaluate(() => (window as unknown as { __kept?: boolean }).__kept)).toBe(
        true,
      );
    });
  });
}

test('Angular Material follows a scoped theme inside the page', async ({ page }) => {
  await open(page, '/#/material', 'minimal', 'light');
  const card = page.getByTestId('mat-card');
  // What the runtime's applyScope() does: the scope gets its own theme attributes.
  await card.evaluate((el) => {
    el.setAttribute('data-tg-theme', 'enterprise');
    el.setAttribute('data-tg-mode', 'light');
  });
  const enterprise = await card.evaluate((el) => {
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'var(--tg-color-primary)';
    el.append(probe);
    const out = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return out;
  });
  const button = page.getByTestId('mat-primary');
  await expect.poll(() => computed(button, 'background-color')).toBe(enterprise);
  await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'minimal');
});
