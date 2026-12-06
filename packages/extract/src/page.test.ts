import { describe, expect, it } from 'vitest';
import { deltaE, parseColor } from './color.js';
import {
  observationsFromPage,
  parseBoxShadow,
  type ElementSample,
  type PageSample,
} from './page.js';

const el = (role: ElementSample['role'], over: Partial<ElementSample> = {}): ElementSample => ({
  role,
  tag: 'div',
  color: '#0f172aff',
  background: '#f8fafcff',
  ownBackground: null,
  border: null,
  borderWidth: 0,
  radius: 0,
  shadow: 'none',
  fontFamily: 'Verdana, sans-serif',
  fontSize: 16,
  fontWeight: 400,
  lineHeight: 25.6,
  padding: [0, 0, 0, 0],
  gap: null,
  width: 100,
  height: 20,
  textLength: 0,
  ...over,
});

const sample: PageSample = {
  url: 'http://test/',
  title: 'Test',
  viewport: { width: 1000, height: 800 },
  prefersDark: false,
  vars: [
    { name: '--brand', value: '#0f766e', color: '#0f766eff' },
    { name: '--color-danger', value: '#b91c1c', color: '#b91c1cff' },
  ],
  elements: [
    el('body', { tag: 'body', ownBackground: '#f8fafcff', width: 1000, height: 2000 }),
    el('heading', { tag: 'h2', fontFamily: 'Georgia, serif', fontSize: 28, fontWeight: 700 }),
    el('heading', { tag: 'h3', fontFamily: 'Georgia, serif', fontSize: 20, fontWeight: 700 }),
    el('text', { tag: 'p', textLength: 300 }),
    el('text', { tag: 'p', textLength: 120, color: '#64748bff', fontSize: 14, lineHeight: 22.4 }),
    el('surface', {
      background: '#ffffffff',
      ownBackground: '#ffffffff',
      border: '#e2e8f0ff',
      borderWidth: 1,
      radius: 12,
      padding: [24, 24, 24, 24],
      shadow: 'rgba(15, 23, 42, 0.08) 0px 4px 16px 0px',
      width: 300,
      height: 300,
    }),
    el('text', { tag: 'p', background: '#ffffffff', textLength: 80 }),
    el('button', {
      background: '#0f766eff',
      ownBackground: '#0f766eff',
      color: '#ffffffff',
      radius: 6,
      padding: [8, 16, 8, 16],
      height: 40,
    }),
    el('button', {
      background: '#0f766eff',
      ownBackground: '#0f766eff',
      color: '#ffffffff',
      radius: 6,
      padding: [8, 16, 8, 16],
      height: 40,
    }),
    el('input', {
      background: '#ffffffff',
      ownBackground: '#ffffffff',
      border: '#e2e8f0ff',
      borderWidth: 1,
      radius: 6,
      padding: [8, 12, 8, 12],
    }),
    el('link', { color: '#0f766eff' }),
  ],
};

const near = (a: { value: unknown } | undefined, hex: string) =>
  a ? deltaE(a.value as never, parseColor(hex)!) : Infinity;

describe('observationsFromPage', () => {
  const obs = observationsFromPage(sample);
  const light = obs.colors.light!;

  it('maps page, text, cards, buttons and borders to roles', () => {
    expect(obs.defaultMode).toBe('light');
    expect(near(light.background, '#f8fafc')).toBeLessThan(1);
    expect(near(light.foreground, '#0f172a')).toBeLessThan(1);
    expect(near(light.mutedForeground, '#64748b')).toBeLessThan(1);
    expect(near(light.surface, '#ffffff')).toBeLessThan(1);
    expect(near(light.primary, '#0f766e')).toBeLessThan(1);
    expect(near(light.primaryForeground, '#ffffff')).toBeLessThan(1);
    expect(near(light.border, '#e2e8f0')).toBeLessThan(1);
    expect(light.primary!.source).toMatch(/button/);
  });

  it('falls back to CSS variables for danger', () => {
    expect(near(light.danger, '#b91c1c')).toBeLessThan(1);
    expect(light.danger!.source).toBe('CSS variable --color-danger');
  });

  it('prefers a CSS variable over link colour when no button has a fill', () => {
    const noButtons = { ...sample, elements: sample.elements.filter((e) => e.role !== 'button') };
    expect(observationsFromPage(noButtons).colors.light!.primary!.source).toBe(
      'CSS variable --brand',
    );
  });

  it('reads typography, radii, shadows and the spacing unit', () => {
    expect(obs.fontFamily?.body?.value).toEqual(['Verdana', 'sans-serif']);
    expect(obs.fontFamily?.heading?.value).toEqual(['Georgia', 'serif']);
    expect(obs.fontSize?.md?.value).toBe(16);
    expect(obs.fontSize?.sm?.value).toBe(14);
    expect(obs.fontSize?.lg?.value).toBe(20);
    expect(obs.fontWeight?.bold?.value).toBe(700);
    expect(obs.lineHeight?.value).toBe(1.6);
    expect(obs.radius?.sm?.value).toBe(6);
    expect(obs.radius?.md?.value).toBe(12);
    expect(obs.shadow?.md?.value).toMatchObject({ offsetY: 4, blur: 16 });
    expect(obs.spaceUnit?.value).toBe(4);
  });

  it('detects a dark page and pill-shaped buttons', () => {
    const dark = observationsFromPage({
      ...sample,
      vars: [],
      elements: [
        el('body', { ownBackground: '#0b1020ff', background: '#0b1020ff', color: '#e2e8f0ff' }),
        el('text', { background: '#0b1020ff', color: '#e2e8f0ff', textLength: 200 }),
        el('button', {
          background: '#f59e0bff',
          ownBackground: '#f59e0bff',
          color: '#1c1300ff',
          radius: 999,
          height: 40,
        }),
      ],
    });
    expect(dark.defaultMode).toBe('dark');
    expect(near(dark.colors.dark!.primary, '#f59e0b')).toBeLessThan(1);
    expect(dark.radius?.sm?.value).toBe(9999);
  });
});

describe('parseBoxShadow', () => {
  it('reads Chrome computed shadows, skipping inset and transparent layers', () => {
    expect(parseBoxShadow('none')).toEqual([]);
    const layers = parseBoxShadow(
      'rgba(0, 0, 0, 0.1) 0px 1px 3px 0px, rgb(0, 0, 0) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0) 0px 0px 0px 0px',
    );
    expect(layers).toHaveLength(1);
    expect(layers[0]).toMatchObject({ offsetX: 0, offsetY: 1, blur: 3, spread: 0 });
    expect(layers[0]!.color.a).toBeCloseTo(0.1);
  });
});
