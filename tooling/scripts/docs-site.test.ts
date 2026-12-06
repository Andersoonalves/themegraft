// Keeps the docs site honest: its theme examples validate and its compiled-CSS sample is real.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileCss, resolveTheme, validateTheme } from '../../packages/core/src/index.js';

const root = new URL('../../', import.meta.url).pathname;
const docsDir = join(root, 'apps/docs');
const pages = readdirSync(docsDir, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.md') && !f.includes('node_modules'))
  .map((f) => ({ file: f, text: readFileSync(join(docsDir, f), 'utf8') }));
const blocks = (text: string, lang: string) =>
  [...text.matchAll(new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]!);
const official = ['enterprise', 'midnight', 'minimal', 'ember', 'prism', 'grove'].map((id) =>
  JSON.parse(readFileSync(join(root, 'themes', `${id}.json`), 'utf8')),
);

describe('docs site', () => {
  const themes = pages.flatMap(({ file, text }) =>
    blocks(text, 'json')
      .filter((b) => b.trimStart().startsWith('{') && b.includes('"dev.themegraft"'))
      .map((b) => ({ file, theme: JSON.parse(b) as Record<string, unknown> })),
  );

  it('has complete theme examples', () => {
    expect(themes.length).toBeGreaterThan(0);
  });

  it.each(themes.map((t) => [t.file, t.theme]))('theme example in %s is valid', (_, theme) => {
    const result = validateTheme(theme, { themes: official });
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it('shows the real compiled CSS of the theme-format example', () => {
    const page = pages.find((p) => p.file === join('guide', 'theme-format.md'))!.text;
    const css = compileCss(resolveTheme(JSON.parse(blocks(page, 'json')[0]!)));
    // Prettier formats the docs with single quotes in selectors.
    const shown = blocks(page, 'css')[0]!.replaceAll("'", '"').trim();
    expect(shown).toBe(css.split('\n').slice(1).join('\n').trim());
  });

  it('includes the setup and workflow part of CONTRIBUTING.md, without relative links', () => {
    const page = pages.find((p) => p.file === join('project', 'contributing.md'))!.text;
    const [, from, to] = /CONTRIBUTING\.md\{(\d+),(\d+)\}/.exec(page)!;
    const lines = readFileSync(join(root, 'CONTRIBUTING.md'), 'utf8')
      .split('\n')
      .slice(Number(from) - 1, Number(to));
    expect(lines[0]).toBe('## Setup');
    expect(lines.at(-1)).toBe('6. Fill in the PR template.');
    expect(lines.join('\n')).not.toMatch(/\]\((?!https?:)/);
  });
});
