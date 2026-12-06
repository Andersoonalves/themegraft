// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { antiFlashSnippet } from './snippet.js';

const run = (code: string) => new Function(code)();
const attrs = () => [
  document.documentElement.getAttribute('data-tg-theme'),
  document.documentElement.getAttribute('data-tg-mode'),
];

function mockSystemDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark') }));
}

describe('antiFlashSnippet', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('applies the stored theme and mode on <html>', () => {
    localStorage.setItem('tg:theme', 'midnight');
    localStorage.setItem('tg:mode', 'dark');
    run(antiFlashSnippet({ defaultTheme: 'minimal', themes: ['minimal', 'midnight'] }));
    expect(attrs()).toEqual(['midnight', 'dark']);
  });

  it('falls back to defaults and resolves system with prefers-color-scheme', () => {
    mockSystemDark(true);
    run(antiFlashSnippet({ defaultTheme: 'minimal' }));
    expect(attrs()).toEqual(['minimal', 'dark']);
    mockSystemDark(false);
    run(antiFlashSnippet({ defaultTheme: 'enterprise', defaultMode: 'system' }));
    expect(attrs()).toEqual(['enterprise', 'light']);
  });

  it('ignores stored values that are not known themes or modes', () => {
    localStorage.setItem('tg:theme', 'evil" onload="x');
    localStorage.setItem('tg:mode', 'sepia');
    run(antiFlashSnippet({ defaultTheme: 'minimal', defaultMode: 'light' }));
    expect(attrs()).toEqual(['minimal', 'light']);
    localStorage.setItem('tg:theme', 'enterprise');
    run(antiFlashSnippet({ defaultTheme: 'minimal', themes: ['minimal'] }));
    expect(attrs()[0]).toBe('minimal');
  });

  it('honours custom storage keys', () => {
    localStorage.setItem('app:t', 'enterprise');
    run(
      antiFlashSnippet({ defaultTheme: 'minimal', storageKeys: { theme: 'app:t', mode: 'app:m' } }),
    );
    expect(attrs()[0]).toBe('enterprise');
  });

  it('is small, stable and cannot close its <script> tag', () => {
    const code = antiFlashSnippet({
      defaultTheme: 'minimal',
      storageKeys: { theme: '</script>', mode: 'm' },
    });
    expect(code).not.toContain('</script>');
    expect(antiFlashSnippet({ defaultTheme: 'minimal' })).toBe(
      antiFlashSnippet({ defaultTheme: 'minimal' }),
    );
    expect(
      new TextEncoder().encode(antiFlashSnippet({ defaultTheme: 'minimal' })).length,
    ).toBeLessThan(1024);
    expect(() => antiFlashSnippet({ defaultTheme: 'Bad Id' })).toThrow();
    expect(() =>
      antiFlashSnippet({ defaultTheme: 'minimal', defaultMode: 'auto' as 'light' }),
    ).toThrow('Invalid default mode "auto"; use light, dark or system.');
  });
});
