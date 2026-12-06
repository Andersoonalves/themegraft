import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  anthropicVisionProvider,
  applyVisionHints,
  parseVisionHints,
  type VisionProvider,
} from './ai.js';
import { extractFromImage } from './index.js';
import { LIGHT_UI, lightUi, png } from './test-fixtures.js';
import { resolveTheme } from '@themegraft/core';

const image = png(400, 200, LIGHT_UI.background, lightUi());
const fake = (answer: unknown): VisionProvider => ({ name: 'fake', describe: async () => answer });

afterEach(() => vi.unstubAllEnvs());

describe('parseVisionHints', () => {
  it('accepts a JSON reply wrapped in prose and rejects bad shapes', () => {
    expect(parseVisionHints('Sure: {"radius":{"sm":4},"shadow":"subtle"} done')).toEqual({
      radius: { sm: 4 },
      shadow: 'subtle',
    });
    expect(parseVisionHints('no json')).toBeUndefined();
    expect(parseVisionHints({ radius: { sm: 500 } })).toBeUndefined();
    expect(parseVisionHints({ colors: { primary: 'red' } })).toBeUndefined();
  });
});

describe('applyVisionHints', () => {
  it('fills only weak values and drops unsafe font names', () => {
    const obs = {
      colors: {
        light: {
          primary: { value: { r: 1, g: 2, b: 3, a: 1 }, source: 'buttons', confidence: 0.9 },
        },
      },
      defaultMode: 'light' as const,
      radius: { sm: { value: 6, source: 'buttons', confidence: 0.8 } },
    };
    const report = applyVisionHints(
      obs,
      {
        fonts: { body: ['Inter', '}body{'] },
        radius: { sm: 20, md: 10 },
        colors: { primary: '#ff0000', surface: '#fefefe' },
      },
      'fake',
    );
    expect(obs.radius.sm.value).toBe(6);
    expect((obs as { radius: { md?: { value: number } } }).radius.md?.value).toBe(10);
    expect(obs.colors.light.primary.source).toBe('buttons');
    expect(report.note).toMatch(/font\.family\.body, radius\.md, color\.surface/);
    expect(
      (obs as { fontFamily?: { body?: { value: string[] } } }).fontFamily?.body?.value,
    ).toEqual(['Inter']);
  });
});

describe('AI refinement in extractFromImage', () => {
  it('skips silently and says so without a key', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect(anthropicVisionProvider()).toBeUndefined();
    const { report } = await extractFromImage(image, { ai: true });
    expect(report.ai).toEqual({
      used: false,
      note: 'AI refinement skipped: no ANTHROPIC_API_KEY is set.',
    });
  });

  it('applies hints from a provider and records it', async () => {
    const { theme, report } = await extractFromImage(image, {
      ai: fake(
        '{"fonts":{"body":["Nunito","sans-serif"]},"radius":{"sm":10,"md":16,"lg":24},"shadow":"strong","style":"soft rounded"}',
      ),
    });
    expect(report.ai.used).toBe(true);
    expect(report.ai.provider).toBe('fake');
    expect(report.ai.note).toMatch(/soft rounded/);
    const t = resolveTheme(theme).tokens;
    expect(t.find((x) => x.path === 'font.family.body')!.values.light).toEqual([
      'Nunito',
      'sans-serif',
    ]);
    expect(t.find((x) => x.path === 'radius.md')!.values.light).toBe('16px');
    expect(report.tokens.find((x) => x.path === 'radius.md')!.source).toBe('AI vision (fake)');
  });

  it('keeps the deterministic theme when the provider fails or answers nonsense', async () => {
    const failing: VisionProvider = {
      name: 'broken',
      describe: async () => {
        throw new Error('401 invalid x-api-key\nstack…');
      },
    };
    const a = await extractFromImage(image, { ai: failing });
    expect(a.report.ai).toEqual({
      used: false,
      provider: 'broken',
      note: 'AI refinement failed and was skipped: 401 invalid x-api-key',
    });
    const b = await extractFromImage(image, { ai: fake('I cannot help') });
    expect(b.report.ai.note).toMatch(/not valid hints JSON/);
  });
});
