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
  });
});
