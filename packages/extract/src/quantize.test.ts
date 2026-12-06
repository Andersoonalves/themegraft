import { describe, expect, it } from 'vitest';
import { deltaE, parseColor } from './color.js';
import { quantize } from './quantize.js';
import { drawRgba, LIGHT_UI, lightUi } from './test-fixtures.js';

describe('quantize (median cut)', () => {
  const pixels = drawRgba(400, 200, LIGHT_UI.background, lightUi());
  const swatches = quantize(pixels, 400, 200);

  it('finds every colour of the mock-up', () => {
    for (const hex of Object.values(LIGHT_UI)) {
      const best = Math.min(...swatches.map((s) => deltaE(s.color, parseColor(hex)!)));
      expect(best, hex).toBeLessThan(3);
    }
  });

  it('sorts by share, which sums to 1, and tracks the image border', () => {
    expect(swatches[0]!.share).toBeGreaterThanOrEqual(swatches[1]!.share);
    expect(swatches.reduce((s, w) => s + w.share, 0)).toBeCloseTo(1, 5);
    const bg = swatches.find((s) => deltaE(s.color, parseColor(LIGHT_UI.background)!) < 3)!;
    expect(bg.edgeShare).toBeCloseTo(1, 5);
  });

  it('is deterministic and ignores transparent pixels', () => {
    expect(quantize(pixels, 400, 200)).toEqual(swatches);
    expect(quantize(new Uint8Array(4 * 4 * 4), 4, 4)).toEqual([]);
  });

  it('rejects a buffer smaller than the size given', () => {
    expect(() => quantize(new Uint8Array(10), 4, 4)).toThrow(/smaller/);
  });
});
