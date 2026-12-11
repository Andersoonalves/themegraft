import { describe, expect, it } from 'vitest';
import {
  composite,
  contrastRatio,
  deltaE,
  isDark,
  parseColor,
  readableOn,
  simulateCvd,
  solidPair,
  toHex,
  toOklch,
  withLightness,
} from './color.js';

const c = (s: string) => parseColor(s)!;

describe('colour toolkit', () => {
  it('parses hex and rgb() forms', () => {
    expect(c('#abc')).toEqual({ r: 170, g: 187, b: 204, a: 1 });
    expect(c('#11223380')).toMatchObject({ r: 17, g: 34, b: 51 });
    expect(c('#11223380').a).toBeCloseTo(0.5, 2);
    expect(c('rgb(1, 2, 3)')).toEqual({ r: 1, g: 2, b: 3, a: 1 });
    expect(c('rgba(255, 0, 0, 0.25)')).toEqual({ r: 255, g: 0, b: 0, a: 0.25 });
    expect(c('rgb(10 20 30 / 50%)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor('oklch(0.5 0.1 200)')).toBeUndefined();
    expect(parseColor('red')).toBeUndefined();
  });

  it('formats hex, with alpha only when translucent', () => {
    expect(toHex(c('#0f766e'))).toBe('#0f766e');
    expect(toHex({ r: 0, g: 0, b: 0, a: 0.4 })).toBe('#00000066');
  });

  it('computes WCAG contrast', () => {
    expect(contrastRatio(c('#fff'), c('#000'))).toBeCloseTo(21, 5);
    expect(contrastRatio(c('#777'), c('#fff'))).toBeCloseTo(4.48, 2);
    expect(contrastRatio(c('#2563eb'), c('#fff'))).toBeCloseTo(5.17, 1);
  });

  it('measures perceptual distance and moves lightness keeping the hue', () => {
    expect(deltaE(c('#336699'), c('#336699'))).toBe(0);
    expect(deltaE(c('#000'), c('#fff'))).toBeGreaterThan(90);
    const blue = c('#2563eb');
    const light = withLightness(blue, 0.8);
    expect(toOklch(light).l).toBeCloseTo(0.8, 2);
    expect(Math.abs(toOklch(light).h - toOklch(blue).h)).toBeLessThan(3);
  });

  it('composites and picks readable text', () => {
    expect(toHex(composite({ r: 0, g: 0, b: 0, a: 0.5 }, c('#fff')))).toBe('#808080');
    expect(isDark(c('#0b1020'))).toBe(true);
    expect(isDark(c('#f8fafc'))).toBe(false);
    expect(toHex(readableOn(c('#1d4ed8')))).toBe('#ffffff');
    expect(contrastRatio(readableOn(c('#facc15')), c('#facc15'))).toBeGreaterThan(7);
  });

  it('simulates colour-vision deficiency (Machado 2009)', () => {
    for (const kind of ['protan', 'deutan', 'tritan'] as const) {
      expect(simulateCvd(c('#ffffff'), kind)).toEqual(c('#ffffff'));
      expect(simulateCvd(c('#000000'), kind)).toEqual(c('#000000'));
    }
    const [red, green] = [c('#d73a49'), c('#28a745')];
    expect(deltaE(red, green)).toBeGreaterThan(25);
    expect(deltaE(simulateCvd(red, 'deutan'), simulateCvd(green, 'deutan'))).toBeLessThan(12);
    expect(deltaE(simulateCvd(red, 'tritan'), simulateCvd(green, 'tritan'))).toBeGreaterThan(20);
  });

  it('makes a fill and its text at the asked contrast', () => {
    for (const hex of ['#facc15', '#2563eb', '#808080', '#00ff00']) {
      for (const min of [4.5, 7]) {
        const [fill, text] = solidPair(c(hex), min);
        expect(contrastRatio(fill, text)).toBeGreaterThanOrEqual(min);
      }
    }
    expect(solidPair(c('#1d4ed8'))[0]).toEqual(c('#1d4ed8'));
  });
});
