import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compile } from '@tailwindcss/node';
import { REQUIRED_TOKENS } from '@themegraft/core';
import { describe, expect, it } from 'vitest';

const pkg = fileURLToPath(new URL('..', import.meta.url));
// Comments mention var(--tg-*) in prose; only declarations count.
const themeCss = readFileSync(new URL('../theme.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const required = new Set(
  REQUIRED_TOKENS.map(
    (t) => `--tg-${t.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replaceAll('.', '-')}`,
  ),
);

async function build(candidates: string[]): Promise<string> {
  // Resolves "@themegraft/tailwind" through the package's own exports, like an app would.
  const compiler = await compile(
    '@import "tailwindcss/theme.css" layer(theme); @import "tailwindcss/utilities.css" layer(utilities); @import "@themegraft/tailwind";',
    { base: pkg, onDependency: () => {} },
  );
  return compiler.build(candidates);
}

describe('@themegraft/tailwind', () => {
  it('maps semantic utilities straight to --tg-* variables', async () => {
    const css = await build([
      'bg-primary',
      'text-primary-foreground',
      'text-muted-foreground',
      'border-border',
      'rounded-md',
      'font-heading',
      'shadow-md',
      'p-tg-4',
    ]);
    expect(css).toMatch(/\.bg-primary \{\s*background-color: var\(--tg-color-primary\);/);
    expect(css).toMatch(
      /\.text-primary-foreground \{\s*color: var\(--tg-color-primary-foreground\);/,
    );
    expect(css).toMatch(/\.text-muted-foreground \{\s*color: var\(--tg-color-muted-foreground\);/);
    expect(css).toMatch(/\.border-border \{[^}]*border-color: var\(--tg-color-border\);/);
    expect(css).toMatch(/\.rounded-md \{\s*border-radius: var\(--tg-radius-md\);/);
    expect(css).toMatch(/\.font-heading \{\s*font-family: var\(--tg-font-family-heading\);/);
    expect(css).toMatch(/\.shadow-md \{[^}]*--tw-shadow: var\(--tg-shadow-md\);/);
    expect(css).toMatch(/\.p-tg-4 \{\s*padding: var\(--tg-space-4\);/);
  });

  it('makes dark: follow the ThemeGraft mode attribute', async () => {
    const css = await build(['dark:bg-surface']);
    expect(css).toContain(
      '.dark\\:bg-surface:where([data-tg-mode="dark"], [data-tg-mode="dark"] *)',
    );
    expect(css).not.toContain('prefers-color-scheme');
  });

  it('keeps opacity modifiers working on theme colors', async () => {
    expect(await build(['bg-primary/50'])).toContain(
      'color-mix(in oklab, var(--tg-color-primary) 50%, transparent)',
    );
  });

  it('uses only contract tokens, with a fallback for optional ones', () => {
    for (const [, name, fallback] of themeCss.matchAll(/var\((--tg-[a-z0-9-]+)(,)?/g)) {
      if (!fallback) expect(required).toContain(name);
    }
  });

  it('exposes the shell and extra colour roles (ADR 0021)', async () => {
    const css = await build(['bg-nav', 'w-nav', 'bg-danger-subtle', 'text-text-2', 'bg-surface-2']);
    expect(css).toMatch(
      /\.bg-nav \{\s*background-color: var\(--tg-nav-background, var\(--tg-color-surface\)\);/,
    );
    expect(css).toMatch(/\.w-nav \{\s*width: var\(--tg-nav-width, 16rem\);/);
    expect(css).toContain('var(--tg-color-danger-subtle, var(--tg-color-muted))');
    expect(css).toContain('var(--tg-color-text2, var(--tg-color-foreground))');
    expect(css).toContain('var(--tg-color-surface2, var(--tg-color-muted))');
  });

  it('exposes the chart colours for fills, strokes and text (ADR 0024)', async () => {
    const css = await build(['bg-chart-1', 'text-chart-2', 'fill-chart-3', 'stroke-chart-8']);
    expect(css).toMatch(
      /\.bg-chart-1 \{\s*background-color: var\(--tg-color-chart-1, var\(--tg-color-primary\)\);/,
    );
    expect(css).toContain('.text-chart-2');
    expect(css).toMatch(/\.fill-chart-3 \{\s*fill: var\(--tg-color-chart-3,/);
    expect(css).toMatch(/\.stroke-chart-8 \{\s*stroke: var\(--tg-color-chart-8,/);
  });
});
