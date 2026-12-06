export class MemoryStorage {
  readonly data = new Map<string, string>();
  readonly calls: string[] = [];
  getItem(key: string): string | null {
    this.calls.push(`get:${key}`);
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.calls.push(`set:${key}`);
    this.data.set(key, value);
  }
}

/** A controllable `matchMedia` for `(prefers-color-scheme: dark)`. */
export function fakeSystemDark(initial: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  };
  return {
    matchMedia: () => mql as unknown as MediaQueryList,
    listeners,
    set(dark: boolean) {
      mql.matches = dark;
      for (const l of [...listeners]) l();
    },
  };
}
