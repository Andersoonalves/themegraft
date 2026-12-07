import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without type declarations
import { buildLlms } from './build-llms.mjs';

const docs = join(new URL('../../', import.meta.url).pathname, 'apps/docs');

describe('build-llms', () => {
  const { index, full } = buildLlms(docs) as { index: string; full: string };

  it('indexes every sidebar page once, with a summary', () => {
    expect(index).toMatch(/^# ThemeGraft\n\n> /);
    expect(index).toContain('- [Create themes with AI](/guide/ai-authoring): ');
    expect(index.match(/\(\/guide\/mcp\)/g)).toHaveLength(1);
    expect(index).toContain('[Full documentation in one file](/llms-full.txt)');
  });

  it('inlines includes and drops VitePress containers', () => {
    expect(full).toContain('## Setup'); // from CONTRIBUTING.md via @include
    expect(full).toContain('color.primaryForeground'); // from docs/theme-contract.md
    expect(full).not.toMatch(/<!--@include|^:::|^outline:/m);
    expect(index).toMatch(/\[Theme contract\]\(\/guide\/contract\): [A-Z]/);
  });
});
