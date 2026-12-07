// @vitest-environment node
import { describe, expect, it } from 'vitest';

describe('server safety (ADR 0009)', () => {
  it('has no browser globals in this environment', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof localStorage).toBe('undefined');
  });

  it('imports every entry and runs without a DOM', async () => {
    const core = await import('./index.js');
    const { createRuntime } = await import('./runtime.js');
    const { antiFlashSnippet } = await import('./snippet.js');
    const personalize = await import('./personalize.js');
    const picker = await import('./picker.js');

    const runtime = createRuntime({ defaultTheme: 'minimal', defaultMode: 'dark' });
    runtime.setTheme('midnight');
    runtime.toggleMode();
    expect([runtime.getTheme(), runtime.getMode(), runtime.getResolvedMode()]).toEqual([
      'midnight',
      'light',
      'light',
    ]);
    runtime.destroy();

    expect(typeof antiFlashSnippet({ defaultTheme: 'minimal' })).toBe('string');
    expect(core.validateTheme({}).ok).toBe(false);

    // Personalization: generating and applying a brand theme needs no DOM either.
    expect(core.validateTheme(core.themeFromColor('#7c3aed'), { strict: true }).ok).toBe(true);
    const branded = createRuntime({ themes: ['minimal', 'custom'], defaultTheme: 'minimal' });
    const personalizer = personalize.createPersonalizer(branded);
    personalizer.setColor('#7c3aed');
    expect([branded.getTheme(), personalizer.getColor()]).toEqual(['custom', '#7c3aed']);
    expect(typeof picker.ThemePickerElement).toBe('function');
  });
});
