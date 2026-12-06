import {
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
      'extract_theme_from_image',
      'extract_theme_from_url',
      'get_theme',
      'list_themes',
      'validate_theme',
    ]);
    const uris = (await c.listResources()).resources.map((r) => r.uri);
    expect(uris).toContain('themegraft://themes/minimal');
    expect(uris).toContain('themegraft://contract');
    const contract = await c.readResource({ uri: 'themegraft://contract' });
    expect(JSON.parse((contract.contents[0] as { text: string }).text).requiredTokens).toContain(
      'color.primary',
    );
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
});
