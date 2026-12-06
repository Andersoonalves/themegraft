import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveTheme, validateTheme } from '@themegraft/core';
import { describe, expect, it } from 'vitest';
import { deltaE, parseColor } from './color.js';
import { ExtractError, extractFromImage } from './index.js';
import { expectAccessible, jpg, LIGHT_UI, lightUi, png } from './test-fixtures.js';

const value = (theme: Parameters<typeof resolveTheme>[0], path: string, mode: 'light' | 'dark') =>
  parseColor(resolveTheme(theme).tokens.find((t) => t.path === path)!.values[mode] as string)!;
const dist = (a: ReturnType<typeof parseColor>, hex: string) => deltaE(a!, parseColor(hex)!);

describe('extractFromImage', () => {
  it('reads a PNG mock-up into a valid, accessible light + dark theme', async () => {
    const { theme, report } = await extractFromImage(
      png(400, 200, LIGHT_UI.background, lightUi()),
      { name: 'Violet' },
    );
    expect(validateTheme(theme, { strict: true }).ok).toBe(true);
    expect(theme.$extensions['dev.themegraft']).toMatchObject({
      id: 'violet',
      defaultMode: 'light',
    });
    expect(dist(value(theme, 'color.background', 'light'), LIGHT_UI.background)).toBeLessThan(3);
    expect(dist(value(theme, 'color.foreground', 'light'), LIGHT_UI.text)).toBeLessThan(3);
    expect(dist(value(theme, 'color.primary', 'light'), LIGHT_UI.primary)).toBeLessThan(3);
    expect(dist(value(theme, 'color.surface', 'light'), LIGHT_UI.surface)).toBeLessThan(3);
    expect(dist(value(theme, 'color.danger', 'light'), LIGHT_UI.danger)).toBeLessThan(3);
    expect(report.source).toEqual({ kind: 'image', ref: '(buffer)' });
    expect(report.measuredModes).toEqual(['light']);
    expect(report.ai).toEqual({ used: false, note: 'AI refinement not requested.' });
    expect(report.notes.join(' ')).toMatch(/fonts, sizes, radii/);
    expectAccessible(theme);
  });

  it('reads a JPEG from disk within tolerance', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tg-extract-'));
    const file = join(dir, 'ui.jpg');
    writeFileSync(file, jpg(400, 200, LIGHT_UI.background, lightUi()));
    const { theme, report } = await extractFromImage(file);
    expect(report.source.ref).toBe(file);
    expect(dist(value(theme, 'color.background', 'light'), LIGHT_UI.background)).toBeLessThan(4);
    expect(dist(value(theme, 'color.primary', 'light'), LIGHT_UI.primary)).toBeLessThan(6);
  });

  it('treats a dark image as dark-first and derives light', async () => {
    const img = png(300, 150, '#0b1020', [
      { x: 20, y: 20, w: 200, h: 8, color: '#e2e8f0' },
      { x: 20, y: 40, w: 200, h: 8, color: '#e2e8f0' },
      { x: 20, y: 80, w: 90, h: 30, color: '#f59e0b' },
    ]);
    const { theme, report } = await extractFromImage(img);
    expect(theme.$extensions['dev.themegraft'].defaultMode).toBe('dark');
    expect(report.measuredModes).toEqual(['dark']);
    expect(dist(value(theme, 'color.primary', 'dark'), '#f59e0b')).toBeLessThan(3);
    expectAccessible(theme);
  });

  it('refuses unsupported formats, missing files and oversized input', async () => {
    await expect(extractFromImage(new TextEncoder().encode('GIF89a...'))).rejects.toThrow(
      ExtractError,
    );
    await expect(extractFromImage('/nope/missing.png')).rejects.toThrow(/Cannot read image/);
    await expect(extractFromImage(png(10, 10, '#fff', []), { maxBytes: 10 })).rejects.toThrow(
      /limit/,
    );
    await expect(
      extractFromImage(png(100, 100, '#fff', []), { maxMegapixels: 0.001 }),
    ).rejects.toThrow(/megapixels/);
  });
});

describe('themeFromPixels (browser-safe)', () => {
  it('gives the same theme as extractFromImage for the same pixels', async () => {
    const { drawRgba } = await import('./test-fixtures.js');
    const { themeFromPixels } = await import('./image.js');
    const pixels = drawRgba(400, 200, LIGHT_UI.background, lightUi());
    const browser = themeFromPixels(pixels, 400, 200, { name: 'Violet' });
    const node = await extractFromImage(png(400, 200, LIGHT_UI.background, lightUi()), {
      name: 'Violet',
    });
    expect(browser.theme).toEqual(node.theme);
    expect(browser.report.ai.used).toBe(false);
  });
});
