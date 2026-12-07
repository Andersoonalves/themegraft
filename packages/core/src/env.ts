// Browser globals the runtime pieces may touch, read lazily so every entry imports on a server.

/** Minimal storage interface; `localStorage`, `sessionStorage` or a cookie adapter fit. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Browser pieces the runtime may touch. Missing pieces turn the matching feature off. */
export interface RuntimeEnv {
  document?: Document;
  storage?: StorageLike | null;
  matchMedia?: (query: string) => MediaQueryList;
}

export function browserEnv(): RuntimeEnv {
  const g = globalThis as Partial<Window & typeof globalThis>;
  if (typeof g.document === 'undefined') return {};
  let storage: StorageLike | null = null;
  try {
    storage = g.localStorage ?? null;
  } catch {
    // Storage can throw when blocked (privacy settings, sandboxed iframes).
  }
  const env: RuntimeEnv = { document: g.document, storage };
  if (typeof g.matchMedia === 'function') env.matchMedia = g.matchMedia.bind(g);
  return env;
}
