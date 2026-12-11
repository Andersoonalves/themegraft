import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { validateTheme } from '@themegraft/core';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, it } from 'vitest';
import { createServer, OFFICIAL_THEMES, type ServerOptions } from './index.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tg-mcp-')));
const outside = realpathSync(mkdtempSync(join(tmpdir(), 'tg-mcp-out-')));
let client: Client | undefined;

/** A 200×100 PNG: white page, dark text bar, teal button. */
function mockPng(): Buffer {
  const img = new PNG({ width: 200, height: 100 });
  for (let y = 0; y < 100; y++) {
    for (let x = 0; x < 200; x++) {
      const text = y > 20 && y < 30 && x > 20 && x < 180;
      const button = y > 50 && y < 80 && x > 20 && x < 90;
      img.data.set(
        [...(text ? [17, 24, 39] : button ? [15, 118, 110] : [255, 255, 255]), 255],
        (y * 200 + x) * 4,
      );
    }
  }
  return PNG.sync.write(img);
}
writeFileSync(join(root, 'ui.png'), mockPng());
writeFileSync(join(outside, 'secret.png'), mockPng());
symlinkSync(join(outside, 'secret.png'), join(root, 'link.png'));
mkdirSync(join(root, 'out'));

async function connect(options: ServerOptions = {}) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer({ root, ...options }).connect(a);
  client = new Client({ name: 'test', version: '0' });
  await client.connect(b);
  return client;
}

async function call(c: Client, name: string, args: Record<string, unknown> = {}) {
  const r = (await c.callTool({ name, arguments: args })) as {
    content: { text: string }[];
    isError?: boolean;
  };
  return { isError: !!r.isError, text: r.content[0]!.text };
}

afterEach(async () => {
  await client?.close();
});

describe('themegraft MCP server', () => {
  it('lists its tools and resources', async () => {
    const c = await connect();
    const tools = (await c.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual([
      'build_css',
      'check_contrast',
      'compare_themes',
      'compose_theme',
      'create_theme',
      'extract_theme_from_image',
      'extract_theme_from_url',
      'get_theme',
      'get_tokens',
      'list_axes',
      'list_themes',
      'update_tokens',
      'validate_theme',
    ]);
    const create = (await c.listTools()).tools.find((t) => t.name === 'create_theme')!;
    expect(create.description).toMatch(/color\.primaryForeground/);
    expect(create.description).toMatch(/fontFamily/);
    // Computed colour roles of ADR 0024 are listed where a theme is written.
    const compose = (await c.listTools()).tools.find((t) => t.name === 'compose_theme')!;
    for (const d of [create.description, compose.description]) {
      expect(d).toMatch(/color\.chart\.1 … color\.chart\.8/);
      expect(d).toMatch(/color\.protanDeutan\.\* \(protan\/deutan\)/);
      expect(d).toMatch(/successSubtleForeground/);
    }
    const uris = (await c.listResources()).resources.map((r) => r.uri);
    expect(uris).toContain('themegraft://themes/minimal');
    expect(uris).toContain('themegraft://contract');
    const contract = await c.readResource({ uri: 'themegraft://contract' });
    const parsed = JSON.parse((contract.contents[0] as { text: string }).text);
    expect(parsed.requiredTokens).toContain('color.primary');
    expect(parsed.requiredTokenTypes['motion.easing.standard']).toBe('cubicBezier');
    const guide = await c.readResource({ uri: 'themegraft://authoring-guide' });
    expect((guide.contents[0] as { text: string }).text).toMatch(/## Required tokens/);
    const prompt = await c.getPrompt({
      name: 'author_theme',
      arguments: { brief: 'calm teal', base: 'grove' },
    });
    expect((prompt.messages[0]!.content as { text: string }).text).toMatch(
      /on top of "grove"[\s\S]*Brief: calm teal/,
    );
  });

  it('lists the customization axes and their stylesheet', async () => {
    const c = await connect();
    const r = JSON.parse((await call(c, 'list_axes', { includeCss: true })).text) as {
      axes: { axis: string; attribute: string; presets: { id: string; sets: object }[] }[];
      css: string;
    };
    const density = r.axes.find((a) => a.axis === 'density')!;
    expect(density.attribute).toBe('data-tg-density');
    expect(density.presets.map((p) => p.id)).toEqual(['compact', 'comfortable', 'spacious']);
    expect(density.presets[0]!.sets).toHaveProperty('control.height', '2rem');
    expect(r.css).toContain('[data-tg-nav="inverse"]');
  });

  it('lists, gets, validates and builds themes', async () => {
    const c = await connect();
    const list = JSON.parse((await call(c, 'list_themes')).text) as { id: string }[];
    expect(list.map((t) => t.id).sort()).toEqual(Object.keys(OFFICIAL_THEMES).sort());
    expect(
      JSON.parse((await call(c, 'get_theme', { id: 'minimal' })).text).$extensions['dev.themegraft']
        .id,
    ).toBe('minimal');
    expect(await call(c, 'get_theme', { id: 'nope' })).toMatchObject({
      isError: true,
      text: expect.stringMatching(/No official theme/),
    });

    const bad = structuredClone(OFFICIAL_THEMES['minimal']!) as unknown as {
      color: { primary: { $value: string } };
    };
    bad.color.primary.$value = '{color.nope}';
    const v = JSON.parse((await call(c, 'validate_theme', { theme: bad })).text);
    expect(v.ok).toBe(false);
    expect(v.errors[0]).toMatchObject({ code: 'UNRESOLVED_REFERENCE', path: 'color.primary' });
    expect(
      JSON.parse(
        (await call(c, 'validate_theme', { theme: JSON.stringify(OFFICIAL_THEMES['minimal']) }))
          .text,
      ).ok,
    ).toBe(true);
    expect(await call(c, 'validate_theme', { theme: '{ nope' })).toMatchObject({
      isError: true,
      text: expect.stringMatching(/not valid JSON/),
    });

    expect((await call(c, 'build_css', { id: 'minimal' })).text).toContain('--tg-color-primary:');
    expect((await call(c, 'build_css', { theme: bad })).isError).toBe(true);
  });

  it('extracts a theme from an image path or base64 data', async () => {
    const c = await connect();
    const byPath = JSON.parse(
      (await call(c, 'extract_theme_from_image', { path: 'ui.png', name: 'Teal' })).text,
    );
    expect(validateTheme(byPath.theme, { strict: true }).ok).toBe(true);
    expect(byPath.theme.color.primary.$value).toBe('#0f766e');
    expect(byPath.summary).toMatch(/Theme "Teal" \(teal\)/);
    expect(byPath.report.source.kind).toBe('image');
    const data = `data:image/png;base64,${mockPng().toString('base64')}`;
    const byData = JSON.parse((await call(c, 'extract_theme_from_image', { data })).text);
    expect(byData.theme.color.primary.$value).toBe('#0f766e');
    expect(await call(c, 'extract_theme_from_image', {})).toMatchObject({
      isError: true,
      text: 'Give exactly one of path or data.',
    });
    expect(await call(c, 'extract_theme_from_image', { data: 'not base64!' })).toMatchObject({
      isError: true,
    });
  });

  it('reads only under the root: traversal and symlink escapes are refused', async () => {
    const c = await connect();
    for (const path of [
      '../' + outside.split('/').pop() + '/secret.png',
      join(outside, 'secret.png'),
      'link.png',
    ]) {
      expect(await call(c, 'extract_theme_from_image', { path }), path).toMatchObject({
        isError: true,
        text: expect.stringMatching(/outside the server root/),
      });
    }
  });

  it('writes only with --allow-write and only under the root', async () => {
    const ro = await connect();
    expect(
      await call(ro, 'build_css', { id: 'minimal', outputPath: 'out/minimal.css' }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/--allow-write/) });
    await ro.close();

    const c = await connect({ allowWrite: true });
    const r = await call(c, 'extract_theme_from_image', {
      path: 'ui.png',
      outputPath: 'out/teal.json',
    });
    expect(r.isError).toBe(false);
    expect(JSON.parse(readFileSync(join(root, 'out/teal.json'), 'utf8')).color.primary.$value).toBe(
      '#0f766e',
    );
    expect(
      (await call(c, 'build_css', { id: 'minimal', outputPath: 'out/minimal.css' })).text,
    ).toMatch(/^Wrote /);
    expect(
      await call(c, 'build_css', { id: 'minimal', outputPath: '../escape.css' }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/outside the server root/) });
    expect(await call(c, 'build_css', { id: 'minimal', outputPath: 'link.png' })).toMatchObject({
      isError: true,
      text: expect.stringMatching(/outside the server root/),
    });
    expect(
      await call(c, 'build_css', { id: 'minimal', outputPath: 'missing/dir/x.css' }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/does not exist/) });
    // A dangling link must not let a write create its target outside the root.
    symlinkSync(join(outside, 'created-by-write.css'), join(root, 'dangling.css'));
    expect(await call(c, 'build_css', { id: 'minimal', outputPath: 'dangling.css' })).toMatchObject(
      { isError: true, text: expect.stringMatching(/broken symbolic link/) },
    );
    expect(existsSync(join(outside, 'created-by-write.css'))).toBe(false);
  });

  it('opens URLs only with --allow-network, and never private addresses by default', async () => {
    const off = await connect();
    expect(await call(off, 'extract_theme_from_url', { url: 'https://example.com' })).toMatchObject(
      { isError: true, text: expect.stringMatching(/--allow-network/) },
    );
    await off.close();
    const on = await connect({ allowNetwork: true });
    for (const url of [
      'http://127.0.0.1:4176/acme.html',
      'http://localhost/',
      'http://169.254.169.254/',
      'http://[::1]/',
    ]) {
      expect(await call(on, 'extract_theme_from_url', { url }), url).toMatchObject({
        isError: true,
        text: expect.stringMatching(/private or local/),
      });
    }
    expect(await call(on, 'extract_theme_from_url', { url: 'file:///etc/passwd' })).toMatchObject({
      isError: true,
    });
  });

  it('creates a theme on a base, repairs contrast and returns CSS', async () => {
    const c = await connect();
    const r = await call(c, 'create_theme', {
      id: 'acme',
      name: 'Acme',
      extends: ['minimal'],
      tokens: {
        'color.primary': { light: '#9ca3af', dark: '#60a5fa' },
        'color.primaryForeground': '#ffffff',
        'radius.md': '10px',
      },
    });
    expect(r.isError).toBe(false);
    const out = JSON.parse(r.text);
    expect(out).toMatchObject({ ok: true, complete: true, accessible: true, contrastFailures: [] });
    expect(out.fixes).toContainEqual(
      expect.objectContaining({ token: 'color.primaryForeground', mode: 'light' }),
    );
    expect(out.summary).toMatch(/Fixed color\.primaryForeground \(light\)/);
    expect(out.css).toContain('--tg-radius-md: 10px');
    expect(out.theme.$extensions['dev.themegraft'].extends).toEqual(['minimal']);
    expect(
      validateTheme(out.theme, { themes: Object.values(OFFICIAL_THEMES), strict: true }).ok,
    ).toBe(true);

    const report = JSON.parse(
      (
        await call(c, 'create_theme', {
          id: 'acme',
          name: 'Acme',
          extends: ['minimal'],
          tokens: { 'color.primaryForeground': '#9ca3af' },
          fixContrast: false,
          standalone: true,
        })
      ).text,
    );
    expect(report).toMatchObject({ ok: true, accessible: false, fixes: [] });
    expect(report.contrastFailures[0]).toMatchObject({ foreground: 'color.primaryForeground' });
    expect(report.theme.$extensions['dev.themegraft'].extends).toBeUndefined();
    expect(validateTheme(report.theme, { strict: true }).ok).toBe(true);
  });

  it('reports invalid input as tool errors', async () => {
    const c = await connect();
    const bad = await call(c, 'create_theme', {
      id: 'Bad Id',
      name: 'Bad',
      tokens: { 'color.primary': 'red' },
    });
    expect(bad.isError).toBe(true);
    expect(JSON.parse(bad.text).errors.map((e: { code: string }) => e.code)).toContain(
      'INVALID_VALUE',
    );
    expect(
      await call(c, 'create_theme', { id: 'x', name: 'X', tokens: { '__proto__.x': '#000000' } }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/not a token path/) });
    expect(await call(c, 'create_theme', { id: 'x', name: 'X', extends: ['nope'] })).toMatchObject({
      isError: true,
    });
  });

  it('updates tokens of an official theme, a JSON theme or a file', async () => {
    const c = await connect();
    const byId = JSON.parse(
      (
        await call(c, 'update_tokens', {
          id: 'ember',
          tokens: { 'color.background': { dark: '#101010' }, 'shadow.lg': null },
        })
      ).text,
    );
    expect(byId).toMatchObject({ ok: true, accessible: true });
    expect(byId.css).toMatch(/--tg-color-background: #101010/);
    expect(byId.css).not.toContain('--tg-shadow-lg');
    writeFileSync(join(root, 'mine.json'), JSON.stringify(OFFICIAL_THEMES['grove']));
    const byPath = JSON.parse(
      (await call(c, 'update_tokens', { path: 'mine.json', tokens: { 'radius.sm': '1px' } })).text,
    );
    expect(byPath.css).toContain('--tg-radius-sm: 1px');
    expect(
      await call(c, 'update_tokens', { path: 'mine.json', id: 'grove', tokens: {} }),
    ).toMatchObject({ isError: true, text: 'Give exactly one of theme, id or path.' });
    expect(
      await call(c, 'update_tokens', { id: 'grove', tokens: { 'color.nope': null } }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/not defined in this theme/) });
  });

  it('composes layers into one standalone theme', async () => {
    const c = await connect();
    const custom = {
      $extensions: {
        'dev.themegraft': {
          contract: '0.1',
          id: 'brand-colors',
          name: 'Brand',
          version: '1.0.0',
          modes: ['light', 'dark'],
        },
      },
      color: { $type: 'color', primary: { $value: '#7c3aed' } },
    };
    const out = JSON.parse(
      (
        await call(c, 'compose_theme', {
          id: 'composed',
          name: 'Composed',
          layers: ['minimal', custom],
          tokens: { 'radius.lg': '20px' },
        })
      ).text,
    );
    expect(out).toMatchObject({ ok: true, complete: true, accessible: true });
    expect(out.theme.$extensions['dev.themegraft'].extends).toBeUndefined();
    expect(out.theme.color.primary.$value).toBe('#7c3aed');
    expect(validateTheme(out.theme, { strict: true }).ok).toBe(true);
  });

  it('lists tokens, compares themes and checks contrast', async () => {
    const c = await connect();
    const tokens = JSON.parse(
      (await call(c, 'get_tokens', { id: 'midnight', prefix: 'color.primary' })).text,
    );
    expect(tokens.tokens.map((t: { path: string }) => t.path)).toContain('color.primaryForeground');
    expect(tokens.tokens[0]).toMatchObject({
      type: 'color',
      cssVar: expect.stringMatching(/^--tg-color-primary/),
    });
    expect(tokens.tokens[0].values).toHaveProperty('dark');

    const diff = JSON.parse(
      (await call(c, 'compare_themes', { a: { id: 'minimal' }, b: { id: 'ember' } })).text,
    );
    expect(diff).toMatchObject({ a: 'minimal', b: 'ember', contrastFailures: { a: [], b: [] } });
    expect(diff.changed.some((d: { path: string }) => d.path === 'color.primary')).toBe(true);
    expect(await call(c, 'compare_themes', { a: {}, b: { id: 'ember' } })).toMatchObject({
      isError: true,
      text: 'Give exactly one of a.theme, a.id or a.path.',
    });

    const ok = JSON.parse((await call(c, 'check_contrast', { id: 'prism' })).text);
    expect(ok.accessible).toBe(true);
    expect(ok.checks).toHaveLength(14);
    const low = structuredClone(OFFICIAL_THEMES['minimal']!) as unknown as {
      color: { mutedForeground: Record<string, unknown> };
    };
    low.color.mutedForeground = { $value: '#cccccc' };
    const bad = JSON.parse((await call(c, 'check_contrast', { theme: low })).text);
    expect(bad.accessible).toBe(false);
    expect(bad.checks.find((x: { pass: boolean }) => !x.pass)).toMatchObject({
      foreground: 'color.mutedForeground',
      mode: 'light',
    });
  });

  it('authoring tools read and write only under the root', async () => {
    const ro = await connect();
    expect(
      await call(ro, 'create_theme', {
        id: 'x',
        name: 'X',
        extends: ['minimal'],
        outputPath: 'out/x.json',
      }),
    ).toMatchObject({ isError: true, text: expect.stringMatching(/--allow-write/) });
    for (const path of [
      '../' + outside.split('/').pop() + '/secret.png',
      join(outside, 'secret.png'),
      'link.png',
    ]) {
      expect(await call(ro, 'get_tokens', { path }), path).toMatchObject({
        isError: true,
        text: expect.stringMatching(/outside the server root/),
      });
    }
    await ro.close();

    const c = await connect({ allowWrite: true });
    const r = JSON.parse(
      (
        await call(c, 'create_theme', {
          id: 'x',
          name: 'X',
          extends: ['minimal'],
          outputPath: 'out/x.json',
        })
      ).text,
    );
    expect(r.written).toBe(join(root, 'out/x.json'));
    expect(
      JSON.parse(readFileSync(join(root, 'out/x.json'), 'utf8')).$extensions['dev.themegraft'].id,
    ).toBe('x');
    for (const outputPath of ['../escape.json', join(outside, 'x.json'), 'link.png']) {
      expect(
        await call(c, 'update_tokens', { id: 'minimal', tokens: {}, outputPath }),
        outputPath,
      ).toMatchObject({ isError: true, text: expect.stringMatching(/outside the server root/) });
    }
    const invalid = await call(c, 'create_theme', {
      id: 'Bad Id',
      name: 'X',
      outputPath: 'out/bad.json',
    });
    expect(invalid.isError).toBe(true);
    expect(JSON.parse(invalid.text).summary).toMatch(/Not written/);
    expect(() => readFileSync(join(root, 'out/bad.json'))).toThrow();
  });
});
