// @themegraft/extract against local fixture pages (packages/extract/fixtures, served on 4176).
// The extractor launches its own headless Chromium; the test page renders the extracted theme
// to compare palettes with the original screenshot.
import { expect, test } from '@playwright/test';
import { compileCss, resolveTheme, validateTheme, type ThemeDocument } from '@themegraft/core';
import {
  decodeImage,
  deltaE,
  extractFromUrl,
  parseColor,
  quantize,
  type ExtractResult,
} from '@themegraft/extract';

const BASE = 'http://127.0.0.1:4176';

const valueOf = (theme: ThemeDocument, path: string, mode: 'light' | 'dark') =>
  resolveTheme(theme).tokens.find((t) => t.path === path)!.values[mode];

function expectColors(
  theme: ThemeDocument,
  mode: 'light' | 'dark',
  expected: Record<string, string>,
  tolerance = 2,
) {
  for (const [path, hex] of Object.entries(expected)) {
    const got = parseColor(valueOf(theme, path, mode) as string)!;
    expect(
      deltaE(got, parseColor(hex)!),
      `${mode} ${path}: got ${String(valueOf(theme, path, mode))}, want ${hex}`,
    ).toBeLessThan(tolerance);
  }
}

test.describe.configure({ timeout: 90_000 });

let acme: ExtractResult;
test.beforeAll(async () => {
  acme = await extractFromUrl(`${BASE}/acme.html`, { dark: true });
});

test('a light page with a dark variant gives a valid theme close to the page', () => {
  const { theme, report } = acme;
  expect(validateTheme(theme, { strict: true }).ok).toBe(true);
  expect(theme.$extensions['dev.themegraft']).toMatchObject({
    id: 'acme-clinic',
    name: 'Acme Clinic',
    defaultMode: 'light',
  });
  expect(report.measuredModes).toEqual(['light', 'dark']);
  expectColors(theme, 'light', {
    'color.background': '#f8fafc',
    'color.foreground': '#0f172a',
    'color.surface': '#ffffff',
    'color.border': '#e2e8f0',
    'color.primary': '#0f766e',
    'color.primaryForeground': '#ffffff',
    'color.danger': '#b91c1c',
    'color.dangerForeground': '#ffffff',
  });
  // Moved for contrast on the derived muted fill; still close to the page's grey.
  expectColors(theme, 'light', { 'color.mutedForeground': '#64748b' }, 8);
  expectColors(theme, 'dark', {
    'color.background': '#020617',
    'color.foreground': '#f1f5f9',
    'color.surface': '#0f172a',
    'color.primary': '#2dd4bf',
    'color.primaryForeground': '#042f2e',
    'color.mutedForeground': '#94a3b8',
  });
  expect(valueOf(theme, 'font.family.body', 'light')).toEqual([
    'Verdana',
    'DejaVu Sans',
    'sans-serif',
  ]);
  expect(valueOf(theme, 'font.family.heading', 'light')).toEqual([
    'Georgia',
    'Times New Roman',
    'serif',
  ]);
  expect(valueOf(theme, 'font.family.mono', 'light')).toEqual(['Courier New', 'monospace']);
  expect(valueOf(theme, 'radius.sm', 'light')).toBe('6px');
  expect(valueOf(theme, 'radius.md', 'light')).toBe('12px');
  expect(valueOf(theme, 'font.lineHeight.body', 'light')).toBe(1.6);
  expect(report.tokens.find((t) => t.path === 'color.primary')!.source).toMatch(/button/);
  expect(acme.screenshot!.byteLength).toBeGreaterThan(1000);
});

test('the extracted theme, rendered, shows the same main colours as the page', async ({ page }) => {
  const { theme } = acme;
  const css = compileCss(resolveTheme(theme));
  const id = theme.$extensions['dev.themegraft'].id;
  const card = `<section class="card"><h2>Title</h2><p>Body text for the card, long enough to wrap once.</p><p class="muted">Secondary line.</p><button>Action</button></section>`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.setContent(`<!doctype html><html data-tg-theme="${id}" data-tg-mode="light"><head><style>${css}
    body { margin: 0; background: var(--tg-color-background); color: var(--tg-color-foreground); font-family: var(--tg-font-family-body); line-height: var(--tg-font-line-height-body); }
    nav { display: flex; gap: 16px; padding: 16px 32px; border-bottom: 1px solid var(--tg-color-border); }
    nav a { color: var(--tg-color-primary); }
    main { padding: 32px; display: grid; gap: 24px; grid-template-columns: repeat(3, 1fr); }
    .card { background: var(--tg-color-surface); color: var(--tg-color-surface-foreground); border: 1px solid var(--tg-color-border); border-radius: var(--tg-radius-md); padding: 24px; box-shadow: var(--tg-shadow-md); }
    .muted { color: var(--tg-color-muted-foreground); font-size: var(--tg-font-size-sm); }
    .alert { background: var(--tg-color-danger); color: var(--tg-color-danger-foreground); padding: 12px 16px; border-radius: var(--tg-radius-sm); }
    button { background: var(--tg-color-primary); color: var(--tg-color-primary-foreground); border: 0; border-radius: var(--tg-radius-sm); padding: 8px 16px; font: inherit; }
  </style></head><body><nav><a href="#">Home</a><a href="#">Doctors</a></nav><main>${card}${card}${card.replace('<button>Action</button>', '<div class="alert">Payment failed.</div>')}</main></body></html>`);
  const rendered = await decodeImage(await page.screenshot({ type: 'png' }));
  const original = await decodeImage(acme.screenshot!);
  // Fine merge so the page grey and the white cards stay apart; 0.5% skips anti-aliasing.
  const opts = { colors: 16, mergeDistance: 1 };
  const mine = quantize(rendered.data, rendered.width, rendered.height, opts);
  const theirs = quantize(original.data, original.width, original.height, opts).filter(
    (s) => s.share >= 0.005,
  );
  expect(theirs.length).toBeGreaterThanOrEqual(3);
  for (const s of theirs) {
    const closest = Math.min(...mine.map((m) => deltaE(m.color, s.color)));
    expect(
      closest,
      `page colour ${JSON.stringify(s.color)} (${Math.round(s.share * 100)}%)`,
    ).toBeLessThan(3);
  }
});

test('a dark-first page gives defaultMode dark, a derived light mode and pill radii', async () => {
  const { theme, report } = await extractFromUrl(`${BASE}/nightly.html`);
  expect(validateTheme(theme, { strict: true }).ok).toBe(true);
  expect(theme.$extensions['dev.themegraft'].defaultMode).toBe('dark');
  expect(report.measuredModes).toEqual(['dark']);
  expectColors(theme, 'dark', {
    'color.background': '#0b1020',
    'color.foreground': '#e2e8f0',
    'color.surface': '#151c33',
    'color.border': '#26304d',
    'color.primary': '#f59e0b',
    'color.primaryForeground': '#1c1300',
  });
  expect(valueOf(theme, 'radius.sm', 'dark')).toBe('9999px');
  expect(report.notes.join(' ')).toMatch(/dark by default/);
});

test('unreachable pages and other schemes fail with a clear error', async () => {
  await expect(extractFromUrl(`${BASE}/missing.html`)).rejects.toThrow(/HTTP 404/);
  await expect(extractFromUrl('file:///etc/hosts')).rejects.toThrow(/Only http and https/);
});
