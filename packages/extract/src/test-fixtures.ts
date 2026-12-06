// Test helpers. Synthetic UI mock-ups for image tests: drawn pixel by pixel, encoded with pngjs / jpeg-js.
import { CONTRAST_PAIRS, resolveTheme, type ThemeDocument } from '@themegraft/core';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { expect } from 'vitest';
import { contrastRatio, parseColor } from './color.js';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export function drawRgba(width: number, height: number, background: string, rects: Rect[]) {
  const data = new Uint8Array(width * height * 4);
  const paint = (x0: number, y0: number, w: number, h: number, hex: string) => {
    const c = parseColor(hex)!;
    for (let y = y0; y < Math.min(height, y0 + h); y++) {
      for (let x = x0; x < Math.min(width, x0 + w); x++) {
        data.set([c.r, c.g, c.b, 255], (y * width + x) * 4);
      }
    }
  };
  paint(0, 0, width, height, background);
  for (const r of rects) paint(r.x, r.y, r.w, r.h, r.color);
  return data;
}

export function png(width: number, height: number, background: string, rects: Rect[]): Uint8Array {
  const img = new PNG({ width, height });
  img.data = Buffer.from(drawRgba(width, height, background, rects));
  return PNG.sync.write(img);
}

export function jpg(width: number, height: number, background: string, rects: Rect[]): Uint8Array {
  return jpeg.encode({ width, height, data: drawRgba(width, height, background, rects) }, 95).data;
}

/** A light "app screen": page, two cards, text lines, a violet button, a red badge. */
export const LIGHT_UI = {
  background: '#f5f3ff',
  surface: '#ffffff',
  text: '#1e1b4b',
  secondary: '#6b7280',
  primary: '#7c3aed',
  danger: '#dc2626',
};

export function lightUi(): Rect[] {
  const c = LIGHT_UI;
  return [
    { x: 20, y: 20, w: 170, h: 160, color: c.surface },
    { x: 210, y: 20, w: 170, h: 160, color: c.surface },
    ...[40, 60, 80].flatMap((y) => [
      { x: 35, y, w: 130, h: 6, color: c.text },
      { x: 225, y, w: 130, h: 6, color: c.text },
    ]),
    { x: 35, y: 100, w: 110, h: 5, color: c.secondary },
    { x: 225, y: 100, w: 110, h: 5, color: c.secondary },
    { x: 35, y: 130, w: 80, h: 28, color: c.primary },
    { x: 225, y: 130, w: 80, h: 28, color: c.primary },
    { x: 320, y: 136, w: 40, h: 14, color: c.danger },
  ];
}

/** Fails with the pair and mode when a contract pair misses its minimum. */
export function expectAccessible(theme: ThemeDocument) {
  const c = (s: string) => parseColor(s)!;
  const resolved = resolveTheme(theme);
  const value = (path: string, mode: 'light' | 'dark') =>
    c(resolved.tokens.find((t) => t.path === path)!.values[mode] as string);
  for (const mode of ['light', 'dark'] as const) {
    for (const p of CONTRAST_PAIRS) {
      const ratio = contrastRatio(value(p.foreground, mode), value(p.background, mode));
      expect(ratio, `${mode} ${p.foreground} on ${p.background}`).toBeGreaterThanOrEqual(p.min);
    }
  }
}
