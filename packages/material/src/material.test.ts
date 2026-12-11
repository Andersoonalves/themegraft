import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REQUIRED_TOKENS } from '@themegraft/core';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

// Comments mention var(--tg-*) in prose; only declarations count.
const css = readFileSync(new URL('../material.css', import.meta.url), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const defined = new Set([...css.matchAll(/^\s*(--mat-[a-z0-9-]+):/gm)].map((m) => m[1]));
const required = new Set(
  REQUIRED_TOKENS.map(
    (t) => `--tg-${t.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replaceAll('.', '-')}`,
  ),
);

describe('@themegraft/material', () => {
  it('defines every system token that mat.theme() emits for the installed Angular Material', () => {
    const { css: theme } = compileString(
      '@use "@angular/material" as mat; html { @include mat.theme((color: mat.$violet-palette, typography: Roboto, density: 0)); }',
      { loadPaths: [fileURLToPath(new URL('../node_modules', import.meta.url))] },
    );
    const emitted = [...new Set([...theme.matchAll(/(--mat-sys-[a-z0-9-]+):/g)].map((m) => m[1]))];
    expect(emitted.length).toBeGreaterThan(100);
    expect(emitted.filter((name) => !defined.has(name))).toEqual([]);
  });

  it('declares the mapping on the root and on every themed scope', () => {
    expect(css).toMatch(/:root,\s*\[data-tg-theme\],/);
    // Customization axes (ADR 0021) on any element re-derive the mapping below it.
    for (const axis of ['density', 'radius', 'font', 'button', 'input', 'card', 'nav']) {
      expect(css).toContain(`[data-tg-${axis}]`);
    }
  });

  it('references only ThemeGraft tokens or its own system tokens', () => {
    for (const [, name, fallback] of css.matchAll(/var\((--[a-z0-9-]+)(,)?/g)) {
      if (name!.startsWith('--mat-sys-')) expect(defined).toContain(name);
      else if (!fallback) expect(required).toContain(name);
    }
  });
});
