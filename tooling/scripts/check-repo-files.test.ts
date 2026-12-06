import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error plain .mjs script without type declarations
import { missingFiles } from './check-repo-files.mjs';

describe('missingFiles', () => {
  it('reports files that do not exist', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tg-'));
    writeFileSync(join(dir, 'a.txt'), '');
    expect(missingFiles(dir, ['a.txt', 'b.txt'])).toEqual(['b.txt']);
  });
});
