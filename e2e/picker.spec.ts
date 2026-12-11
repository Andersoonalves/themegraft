import { expect, test, type Page } from '@playwright/test';

// The complete <tg-theme-picker> (ADR 0025) on examples/vanilla/picker.html, in pt-BR.
const picker = (page: Page) => page.getByTestId('picker');
const html = (page: Page, attr: string) => page.locator('html').getAttribute(attr);
const navBackground = (page: Page) =>
  page.evaluate(() =>
    getComputedStyle(document.querySelector('.side')!).getPropertyValue('background-color'),
  );

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await page.goto('/picker.html');
  await expect(picker(page).getByTestId('tgp-undo')).toBeVisible();
});

test('speaks pt-BR: style looks, a text size slider and plain on/off switches', async ({
  page,
}) => {
  const p = picker(page);
  await expect(p).toHaveAttribute('aria-label', 'Configurações de tema');
  await expect(p.locator('legend').first()).toHaveText('Tema');

  // A look sets several parts at once; "Original" goes back to the theme's own design.
  await p.getByTestId('tgp-look-rounded').locator('..').click();
  expect(await html(page, 'data-tg-radius')).toBe('round');
  expect(await html(page, 'data-tg-button')).toBe('pill');
  await expect(p.getByTestId('tgp-reset-style')).toBeVisible();
  await p.getByTestId('tgp-look-theme').locator('..').click();
  expect(await html(page, 'data-tg-radius')).toBeNull();

  // Text size: a slider with the current size spoken in words.
  const size = p.getByTestId('tgp-text-size');
  await expect(size).toHaveAccessibleName('Tamanho do texto');
  await size.fill('2');
  expect(await html(page, 'data-tg-text')).toBe('lg');
  await expect(size).toHaveAttribute('aria-valuetext', 'Grande');

  // Switches: on picks the accessible value, off gives the theme back.
  const legible = p.getByTestId('tgp-switch-font');
  await expect(legible).toHaveAccessibleName(/Fonte fácil de ler/);
  await legible.check();
  expect(await html(page, 'data-tg-font')).toBe('legible');
  await expect(p.getByTestId('tgp-reading').locator('.tgp-count')).toHaveText('2');
  await p.getByTestId('tgp-reset-reading').click();
  expect(await html(page, 'data-tg-font')).toBeNull();
  expect(await html(page, 'data-tg-text')).toBeNull();
  await expect(legible).not.toBeChecked();

  // Fine-tune: every part as mini previews, "Like my device" where the OS has a setting.
  await p.getByText('Ajustes finos').click();
  await expect(p.getByTestId('tgp-axis-motion-system').locator('..')).toContainText(
    'Como no dispositivo',
  );
});

test('a custom sidebar colour applies and is painted before any script on reload', async ({
  page,
}) => {
  const p = picker(page);
  await p.getByText('Ajustes finos').click();
  await expect(p.getByTestId('tgp-nav-hex')).toBeHidden();
  await p.getByTestId('tgp-axis-nav-custom').locator('..').click();
  await p.getByTestId('tgp-nav-hex').fill('#0f172a');
  await p.getByTestId('tgp-nav-hex').press('Enter');
  await expect.poll(() => navBackground(page)).toBe('rgb(15, 23, 42)');

  await page.addInitScript(() => {
    const w = window as unknown as { __navAtParse?: string };
    new MutationObserver(() => {
      if (w.__navAtParse === undefined && document.querySelector('main')) {
        const root = document.documentElement;
        w.__navAtParse = `${root.getAttribute('data-tg-nav')}|${root.style.getPropertyValue('--tg-nav-custom-background')}`;
      }
    }).observe(document, { subtree: true, childList: true });
  });
  await page.reload();
  expect(
    await page.evaluate(() => (window as unknown as { __navAtParse?: string }).__navAtParse),
  ).toBe('custom|#0f172a');
});

test('brand colour options regenerate the theme and survive a reload', async ({ page }) => {
  const p = picker(page);
  await p.getByTestId('tgp-hex').fill('#0ea5e9');
  await p.getByTestId('tgp-hex').press('Enter');
  expect(await html(page, 'data-tg-theme')).toBe('custom');
  await p.getByText('Opções de cor').click();
  await p.getByTestId('tgp-variant').selectOption('mono');
  await p.getByTestId('tgp-contrast').selectOption('high');
  await page.reload();
  await expect(p.getByTestId('tgp-variant')).toHaveValue('mono');
  await expect(p.getByTestId('tgp-contrast')).toHaveValue('high');
});

test('copy link, then open it: preview with keep or discard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const p = picker(page);
  await p.getByTestId('tgp-theme-midnight').locator('..').click();
  await p.getByTestId('tgp-mode-dark').locator('..').click();
  await p.getByText('Compartilhar').click();
  await p.getByTestId('tgp-copy-link').click();
  await expect(p.getByTestId('tgp-status')).toHaveText('Link copiado.');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(link).searchParams.get('tg')).toMatch(/^tg1\./);

  // Someone else, with their own stored look, opens the link.
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  expect(await html(page, 'data-tg-theme')).toBe('midnight'); // painted by the snippet
  await expect(p.getByTestId('tgp-preview')).toBeVisible();
  await expect(p.getByTestId('tgp-preview')).toContainText('prévia');
  await p.getByTestId('tgp-discard').click();
  expect(await html(page, 'data-tg-theme')).toBe('minimal');
  await expect(p.getByTestId('tgp-preview')).toBeHidden();
  expect(new URL(page.url()).searchParams.has('tg')).toBe(false);

  await page.goto(link);
  await p.getByTestId('tgp-keep').click();
  await expect(p.getByTestId('tgp-status')).toHaveText('Visual mantido.');
  await page.goto('/picker.html');
  expect(await html(page, 'data-tg-theme')).toBe('midnight');
  await expect(p.getByTestId('tgp-preview')).toBeHidden();
});

test('a bad pasted code gets a friendly error; undo and redo by keyboard', async ({ page }) => {
  const p = picker(page);
  await p.getByText('Compartilhar').click();
  await p.getByTestId('tgp-paste').fill('nope');
  await p.getByTestId('tgp-paste').press('Enter');
  await expect(p.getByTestId('tgp-paste-error')).toHaveText(
    'Isso não é um código do ThemeGraft. Os códigos começam com tg1.',
  );
  await expect(p.getByTestId('tgp-paste')).toHaveAttribute('aria-invalid', 'true');

  await expect(p.getByTestId('tgp-undo')).toBeDisabled();
  await p.getByTestId('tgp-theme-ember').locator('..').click();
  await expect(p.getByTestId('tgp-undo')).toBeEnabled();
  await p.getByTestId('tgp-undo').focus();
  await page.keyboard.press('Enter');
  expect(await html(page, 'data-tg-theme')).toBe('minimal');
  await p.getByTestId('tgp-redo').focus();
  await page.keyboard.press('Enter');
  expect(await html(page, 'data-tg-theme')).toBe('ember');
});

test('saves, applies and deletes a look; reset all goes back to the defaults', async ({ page }) => {
  const p = picker(page);
  await p.getByTestId('tgp-theme-midnight').locator('..').click();
  await p.getByText('Meus visuais').click();
  await p.getByTestId('tgp-look-name').fill('Noite');
  await p.getByTestId('tgp-look-save').click();
  await expect(p.getByTestId('tgp-status')).toHaveText('“Noite” salvo.');

  await p.getByTestId('tgp-reset-all').click();
  await expect(p.getByTestId('tgp-status')).toHaveText('Tudo voltou ao padrão.');
  expect(await html(page, 'data-tg-theme')).toBe('minimal');

  await p.getByRole('button', { name: 'Aplicar: Noite' }).click();
  expect(await html(page, 'data-tg-theme')).toBe('midnight');
  await p.getByRole('button', { name: 'Apagar Noite' }).click();
  await expect(p.getByTestId('tgp-look-list')).toHaveText('Nenhum visual salvo ainda.');
  await expect(p.getByTestId('tgp-look-name')).toBeFocused();
});
