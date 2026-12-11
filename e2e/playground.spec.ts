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

// The controls column folds its sections; tests open them all first.
const openSections = (page: Page) =>
  page.evaluate(() => {
    for (const d of document.querySelectorAll<HTMLDetailsElement>('details.pg-sec')) d.open = true;
  });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await openSections(page);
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
  await expect(radios).toHaveCount(7); // six official themes and the custom one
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

// Customization axes (ADR 0021): one part changes, the rest of the theme stays.
test.describe('customize parts', () => {
  const parts = {
    button: '.app-header .btn-primary',
    card: '.chart-card',
    input: '.field input',
    side: '.app-side',
    cell: 'tbody td',
  };
  const look = (page: Page) =>
    page.evaluate((p) => {
      const css = (sel: string, prop: string) =>
        getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop);
      return {
        buttonRadius: css(p.button, 'border-radius'),
        buttonHeight: css(p.button, 'min-height'),
        cardRadius: css(p.card, 'border-radius'),
        cardShadow: css(p.card, 'box-shadow'),
        inputBorder: css(p.input, 'border-top-width'),
        inputHeight: css(p.input, 'min-height'),
        sideBackground: css(p.side, 'background-color'),
        cellPadding: css(p.cell, 'padding-top'),
        primary: css('body', '--tg-color-primary'),
        font: css('body', 'font-family'),
      };
    }, parts);
  const pick = (page: Page, axis: string, value: string) =>
    page.getByTestId(`axis-${axis}-${value}`).check();

  test('the button axis changes only buttons, and persists', async ({ page }) => {
    const before = await look(page);
    await pick(page, 'button', 'square');
    await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'square');
    await expect.poll(async () => (await look(page)).buttonRadius).toBe('0px');
    const after = await look(page);
    expect({ ...after, buttonRadius: '' }).toEqual({ ...before, buttonRadius: '' });
    expect(before.buttonRadius).not.toBe('0px');

    await page.reload();
    await openSections(page);
    await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'square');
    await expect(page.getByTestId('axis-button-square')).toBeChecked();
    await page.getByTestId('axes-reset').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-tg-button');
    await expect.poll(async () => (await look(page)).buttonRadius).toBe(before.buttonRadius);
  });

  test('density, sidebar and cards each change their own part', async ({ page }) => {
    const before = await look(page);
    await pick(page, 'density', 'compact');
    await expect.poll(async () => (await look(page)).inputHeight).toBe('32px');
    let now = await look(page);
    expect(now.buttonHeight).toBe('32px');
    expect(now.cellPadding).not.toBe(before.cellPadding);
    expect([now.sideBackground, now.cardRadius, now.primary]).toEqual([
      before.sideBackground,
      before.cardRadius,
      before.primary,
    ]);

    await pick(page, 'nav', 'inverse');
    await expect
      .poll(async () => (await look(page)).sideBackground)
      .toBe(await token(page, 'body', '--tg-color-inverse-surface').then(hexToRgb));
    now = await look(page);
    expect([now.cardShadow, now.buttonRadius]).toEqual([before.cardShadow, before.buttonRadius]);

    await pick(page, 'card', 'elevated');
    await expect.poll(async () => (await look(page)).cardShadow).not.toBe(before.cardShadow);
    expect((await look(page)).inputBorder).toBe(before.inputBorder);
  });

  test('axes win over every theme in both modes, and reach theme scopes', async ({ page }) => {
    await pick(page, 'button', 'pill');
    for (const theme of ['Enterprise', 'Ember']) {
      await page.getByTestId('theme-select').getByRole('radio', { name: theme }).check();
      for (const mode of ['light', 'dark']) {
        await page.getByTestId(`mode-${mode}`).click();
        await expect
          .poll(() => token(page, 'body', '--tg-button-radius'))
          .toBe(await token(page, 'body', '--tg-radius-full'));
      }
    }
    // The gallery as a scope of another theme (editor preview) still follows the axis.
    const edited = structuredClone(minimal);
    edited.$extensions['dev.themegraft'].id = 'my-theme';
    edited.color.primary.$value = '#0f766e';
    await page.getByTestId('theme-json').fill(JSON.stringify(edited));
    await expect(page.locator('#gallery')).toHaveAttribute('data-tg-theme', 'playground-preview');
    expect(await token(page, '#gallery', '--tg-button-radius')).toBe(
      await token(page, '#gallery', '--tg-radius-full'),
    );
  });
});

// Accessibility and style axes (ADR 0022).
test.describe('accessibility axes', () => {
  const px = (page: Page, sel: string, prop: string) =>
    page.evaluate(
      ([s, p]) => parseFloat(getComputedStyle(document.querySelector(s!)!).getPropertyValue(p!)),
      [sel, prop],
    );

  test('text size scales every font size, and only text', async ({ page }) => {
    // The preview wears the axes; the playground controls keep their own size.
    const body = await px(page, '#gallery', 'font-size');
    const h1 = await px(page, '#gallery h2', 'font-size');
    const radius = await token(page, 'body', '--tg-button-radius');
    await page.getByTestId('axis-text-xl').check();
    await expect(page.locator('html')).toHaveAttribute('data-tg-text', 'xl');
    await expect.poll(() => px(page, '#gallery', 'font-size')).toBeCloseTo(body * 1.25, 1);
    expect(await px(page, '#gallery h2', 'font-size')).toBeGreaterThan(h1);
    expect(await token(page, 'body', '--tg-button-radius')).toBe(radius);
  });

  test('system contrast and motion follow the OS setting without script', async ({ page }) => {
    const muted = await token(page, 'body', '--tg-color-muted-foreground');
    await page.getByTestId('axis-contrast-system').check();
    await page.getByTestId('axis-motion-system').check();
    expect(await token(page, 'body', '--tg-color-muted-foreground')).toBe(muted);
    expect(await token(page, 'body', '--tg-motion-scale')).toBe('1');
    await page.emulateMedia({ contrast: 'more', reducedMotion: 'reduce' });
    await expect.poll(() => token(page, 'body', '--tg-color-muted-foreground')).not.toBe(muted);
    expect(await token(page, 'body', '--tg-motion-scale')).toBe('0');
    expect(await px(page, '#gallery', 'transition-duration')).toBe(0);
  });
});

// The playground layout: preview on the left, every control in a column on the right.
test.describe('layout', () => {
  test('the controls column keeps its own look whatever the theme and axes', async ({ page }) => {
    const chrome = () =>
      page.getByTestId('brand-apply').evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.fontFamily, s.textTransform, s.borderTopLeftRadius, s.backgroundColor].join('|');
      });
    const before = await chrome();
    await page.getByTestId('theme-select').getByRole('radio', { name: 'Prism' }).check();
    await page.getByTestId('axis-button-caps').check();
    await page.getByTestId('axis-font-mono').check();
    await page.getByTestId('axis-radius-sharp').check();
    await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'caps');
    // The preview changes…
    await expect
      .poll(() =>
        page
          .locator('.app-header .btn-primary')
          .evaluate((el) => getComputedStyle(el).textTransform),
      )
      .toBe('uppercase');
    // …the controls do not.
    expect(await chrome()).toBe(before);
  });

  test('axis controls are generated from AXES, one group per axis', async ({ page }) => {
    const groups = page.locator('#axes fieldset');
    expect(await groups.count()).toBeGreaterThanOrEqual(10);
    await expect(page.getByTestId('axis-vision-tritan')).toBeAttached();
    // Grouped for people; axes with a system value offer "Follow system" (ADR 0022).
    const a11y = page.getByTestId('axis-group-accessibility');
    await expect(a11y.locator('legend')).toContainText(['Text size', 'Motion', 'Contrast']);
    await expect(a11y.getByText('Follow system')).toHaveCount(2);
    // The sidebar colour shows with the custom sidebar, and sets its colour.
    await expect(page.getByTestId('nav-color')).toBeHidden();
    await page.getByTestId('axis-nav-custom').check();
    await page.getByTestId('nav-color').fill('#14532d');
    await expect(page.locator('html')).toHaveAttribute('data-tg-nav', 'custom');
    await expect(page.getByTestId('axis-nav-custom')).toBeChecked();
    await expect
      .poll(() => page.locator('.app-side').evaluate((el) => getComputedStyle(el).backgroundColor))
      .toBe('rgb(20, 83, 45)');
  });

  test('brand colour and generator options build the custom theme', async ({ page }) => {
    await page.getByTestId('brand-hex').fill('#0f766e');
    await page.getByTestId('brand-apply').click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'custom');
    await expect.poll(() => token(page, '#gallery', '--tg-color-primary')).toBe('#0f766e');
    const background = await token(page, '#gallery', '--tg-color-background');
    await page.getByTestId('brand-neutral-on').check();
    await page.getByTestId('brand-neutral').fill('#a16207');
    await expect.poll(() => token(page, '#gallery', '--tg-color-background')).not.toBe(background);
    await page.getByTestId('brand-variant-mono').check();
    await expect.poll(() => token(page, '#gallery', '--tg-color-primary')).not.toBe('#0f766e');
    // The colour swatches read the derived colours live.
    await expect(page.getByTestId('color-swatches')).toContainText('chart.8');
    await expect(page.getByTestId('color-swatches').locator('code').first()).toHaveText(/^#/);

    await page.getByTestId('reset-all').click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'minimal');
    await expect(page.locator('html')).not.toHaveAttribute('data-tg-nav');
  });

  test('share codes, links, undo/redo and saved looks (ADR 0023)', async ({ page }) => {
    await page.getByTestId('theme-select').getByRole('radio', { name: 'Grove' }).check();
    await page.getByTestId('axis-button-pill').check();
    const code = await page.getByTestId('share-code').textContent();
    expect(code).toMatch(/^tg1\./);

    // Undo and redo walk the history.
    await page.getByTestId('undo').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-tg-button');
    await page.getByTestId('redo').click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'pill');

    // Saved looks.
    await page.getByTestId('preset-name').fill('Forest pill');
    await page.getByTestId('preset-form').getByRole('button', { name: 'Save' }).click();
    await page.getByTestId('reset-all').click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'minimal');
    await page.getByRole('button', { name: 'Apply Forest pill' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'grove');
    await expect(page.locator('html')).toHaveAttribute('data-tg-button', 'pill');

    // Pasting a code; a bad one is refused.
    await page.getByTestId('reset-all').click();
    await page.getByTestId('import-code').fill('nonsense');
    await page.getByTestId('import-form').getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByTestId('import-status')).toContainText('not a ThemeGraft settings code');
    await page.getByTestId('import-code').fill(code!);
    await page.getByTestId('import-form').getByRole('button', { name: 'Apply' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'grove');

    // A ?tg= link previews the look until it is kept.
    await page.getByTestId('reset-all').click();
    await page.goto(`/?tg=${code}`);
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'grove');
    await expect(page.getByTestId('shared-preview')).toBeVisible();
    await page.getByTestId('shared-keep').click();
    await expect(page.getByTestId('shared-preview')).toBeHidden();
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-tg-theme', 'grove');
  });

  test('on a phone the controls open as a sheet and close with Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const panel = page.getByTestId('controls');
    await expect(panel).not.toBeInViewport();
    const open = page.getByRole('button', { name: 'Customize' });
    await open.click();
    await expect(open).toHaveAttribute('aria-expanded', 'true');
    await expect(panel).toBeInViewport();
    await page.getByTestId('mode-dark').click();
    await expect(page.locator('html')).toHaveAttribute('data-tg-mode', 'dark');
    await page.keyboard.press('Escape');
    await expect(open).toHaveAttribute('aria-expanded', 'false');
    await expect(open).toBeFocused();
  });
});

function hexToRgb(hex: string): string {
  const n = (i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `rgb(${n(1)}, ${n(3)}, ${n(5)})`;
}
