// Test-only helpers (not exported from the package entries).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const themesDir = new URL('../../../themes/', import.meta.url);

export const OFFICIAL_THEME_IDS = [
  'minimal',
  'enterprise',
  'midnight',
  'ember',
  'prism',
  'grove',
] as const;

export function loadOfficialTheme(
  id: (typeof OFFICIAL_THEME_IDS)[number],
): Record<string, unknown> {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`${id}.json`, themesDir)), 'utf8'));
}

/** A small valid theme; `tokens` become the token groups, `meta` patches the metadata. */
export function makeTheme(
  tokens: Record<string, unknown> = {},
  meta: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    $extensions: {
      'dev.themegraft': {
        contract: '0.1',
        id: 'test',
        name: 'Test',
        version: '1.0.0',
        modes: ['light', 'dark'],
        ...meta,
      },
    },
    ...tokens,
  };
}
