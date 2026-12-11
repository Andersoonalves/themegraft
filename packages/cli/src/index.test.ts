import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateTheme } from '@themegraft/core';
import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { EXIT, run } from './index.js';

const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };
const minimal = new URL('../../../themes/minimal.json', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'tg-cli-'));

async function cli(...argv: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, { stdout: (t) => (stdout += t), stderr: (t) => (stderr += t) });
  return { code, stdout, stderr };
}

/** A 200×100 PNG: white page, dark text bar, teal button. */
function mockPng(): Buffer {
  const img = new PNG({ width: 200, height: 100 });
  for (let y = 0; y < 100; y++) {
    for (let x = 0; x < 200; x++) {
      const i = (y * 200 + x) * 4;
      const rgb =
        y > 20 && y < 30 && x > 20 && x < 180
          ? [17, 24, 39]
          : y > 50 && y < 80 && x > 20 && x < 90
            ? [15, 118, 110]
            : [255, 255, 255];
      img.data.set([...rgb, 255], i);
    }
  }
  return PNG.sync.write(img);
}

describe('themegraft validate', () => {
  it('accepts a valid theme', async () => {
    const r = await cli('validate', minimal);
    expect(r).toMatchObject({ code: EXIT.ok, stdout: `${minimal} is a valid theme.\n` });
  });

  it('lists errors with paths and exits 1', async () => {
    const file = join(dir, 'bad.json');
    const theme = JSON.parse(readFileSync(minimal, 'utf8'));
    theme.color.primary.$value = '{color.nope}';
    writeFileSync(file, JSON.stringify(theme));
    const r = await cli('validate', file);
    expect(r.code).toBe(EXIT.failed);
    expect(r.stderr).toMatch(/color\.primary: .*\[UNRESOLVED_REFERENCE\]/);
  });

  it('reports unreadable and malformed files', async () => {
    expect(await cli('validate', join(dir, 'missing.json'))).toMatchObject({
      code: EXIT.failed,
      stderr: expect.stringMatching(/Cannot read/),
    });
    const bad = join(dir, 'broken.json');
    writeFileSync(bad, '{ nope');
    expect(await cli('validate', bad)).toMatchObject({
      code: EXIT.failed,
      stderr: expect.stringMatching(/not valid JSON/),
    });
  });
});

describe('themegraft build', () => {
  it('prints CSS, or writes it with -o', async () => {
    const r = await cli('build', minimal);
    expect(r.code).toBe(EXIT.ok);
    expect(r.stdout).toContain('--tg-color-primary:');
    const out = join(dir, 'minimal.css');
    expect((await cli('build', minimal, '-o', out)).code).toBe(EXIT.ok);
    expect(readFileSync(out, 'utf8')).toBe(r.stdout);
  });
});

describe('themegraft extract', () => {
  it('writes a valid theme and its report from an image', async () => {
    const image = join(dir, 'ui.png');
    writeFileSync(image, mockPng());
    const out = join(dir, 'brand.json');
    const r = await cli('extract', image, '-o', out, '--name', 'Brand');
    expect(r.code).toBe(EXIT.ok);
    const theme = JSON.parse(readFileSync(out, 'utf8'));
    expect(validateTheme(theme, { strict: true }).ok).toBe(true);
    expect(theme.$extensions['dev.themegraft'].id).toBe('brand');
    expect(theme.color.primary.$value).toBe('#0f766e');
    const report = JSON.parse(readFileSync(join(dir, 'brand.report.json'), 'utf8'));
    expect(report.source.kind).toBe('image');
    expect(r.stderr).toMatch(/Theme "Brand" \(brand\)/);
    expect(r.stderr).toContain(`Wrote ${out}`);
  });

  it('prints the theme to stdout without -o', async () => {
    const image = join(dir, 'ui2.png');
    writeFileSync(image, mockPng());
    const r = await cli('extract', image);
    expect(r.code).toBe(EXIT.ok);
    expect(JSON.parse(r.stdout).$extensions['dev.themegraft'].name).toBe('Extracted');
  });

  it('refuses non-http URLs and unreadable images with exit 1', async () => {
    const r = await cli('extract', 'file:///etc/passwd');
    expect(r).toMatchObject({
      code: EXIT.failed,
      stderr: expect.stringMatching(/Only http and https/),
    });
    expect((await cli('extract', join(dir, 'nope.png'))).code).toBe(EXIT.failed);
  });
});

describe('usage', () => {
  it('exits 2 on bad usage and 0 on --version', async () => {
    expect((await cli('nope')).code).toBe(EXIT.usage);
    expect((await cli('validate')).code).toBe(EXIT.usage);
    expect((await cli('extract', 'https://example.com', '--timeout', 'soon')).code).toBe(
      EXIT.usage,
    );
    const v = await cli('--version');
    expect(v).toMatchObject({ code: EXIT.ok, stdout: `${version}\n` });
  });
});

describe('themegraft themes', () => {
  it('lists the official themes', async () => {
    const r = await cli('themes');
    expect(r.code).toBe(EXIT.ok);
    for (const id of ['minimal', 'enterprise', 'midnight', 'ember', 'prism', 'grove']) {
      expect(r.stdout).toMatch(new RegExp(`^${id} `, 'm'));
    }
  });
});

describe('themegraft axes', () => {
  it('lists the axes and prints their stylesheet', async () => {
    const r = await cli('axes');
    expect(r.code).toBe(EXIT.ok);
    expect(r.stdout).toMatch(/^density {2}data-tg-density {2}compact \| comfortable \| spacious$/m);
    expect(r.stdout).toMatch(/^nav /m);
    const css = await cli('axes', '--css');
    expect(css.stdout).toContain('[data-tg-button="pill"]');
  });
});

describe('themegraft contrast', () => {
  it('passes an official theme by id or file', async () => {
    for (const source of ['grove', minimal]) {
      const r = await cli('contrast', source);
      expect(r.code, source).toBe(EXIT.ok);
      expect(r.stdout.match(/^pass /gm)).toHaveLength(14);
      expect(r.stderr).toMatch(/All 14 pairs pass/);
    }
  });

  it('lists failing pairs and exits 1', async () => {
    const file = join(dir, 'low.json');
    const theme = JSON.parse(readFileSync(minimal, 'utf8'));
    theme.color.mutedForeground = { $value: '#cccccc' };
    writeFileSync(file, JSON.stringify(theme));
    const r = await cli('contrast', file);
    expect(r.code).toBe(EXIT.failed);
    expect(r.stdout).toMatch(/^FAIL {2}light {2}color\.mutedForeground on color\.muted +\d/m);
    expect(r.stderr).toMatch(/pair\(s\) fail/);
  });

  it('validates and builds a theme that extends an official one', async () => {
    const file = join(dir, 'child.json');
    writeFileSync(
      file,
      JSON.stringify({
        $extensions: {
          'dev.themegraft': {
            contract: '0.1',
            id: 'child',
            name: 'Child',
            version: '1.0.0',
            modes: ['light', 'dark'],
            extends: ['minimal'],
          },
        },
        radius: { md: { $value: '9px' } },
      }),
    );
    expect((await cli('validate', file)).code).toBe(EXIT.ok);
    expect((await cli('build', file)).stdout).toContain('--tg-radius-md: 9px');
    expect((await cli('contrast', file)).code).toBe(EXIT.ok);
  });
});
