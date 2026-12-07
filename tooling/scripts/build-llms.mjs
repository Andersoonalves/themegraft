// Writes llms.txt (an index of the docs) and llms-full.txt (every page, as Markdown) into the docs
// site's public folder, so an assistant can read the whole documentation in one request.
// Pages and their order come from the VitePress sidebar.
//
//   node tooling/scripts/build-llms.mjs [--out dir]   (default: apps/docs/public)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const noFrontmatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n/, '');

/** Inlines `<!--@include: file{from,to}-->`, drops front matter and `::: tip Title` containers. */
function toPlainMarkdown(text, file) {
  return noFrontmatter(text)
    .replace(/<!--@include: ([^{}\s]+?)(?:\{(\d+),(\d+)\})?-->/g, (_, path, from, to) => {
      const lines = readFileSync(resolve(dirname(file), path), 'utf8').split('\n');
      const text = (from ? lines.slice(Number(from) - 1, Number(to)) : lines).join('\n');
      return noFrontmatter(text).trim();
    })
    .replace(/^::: \w+(?: (.+))?$/gm, (_, title) => (title ? `**${title}**` : ''))
    .replace(/^:::$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Sidebar pages, in order: `{ text, link }`. */
export function sidebarPages(configText) {
  const sidebar = configText.slice(configText.indexOf('sidebar:'));
  const pages = [...sidebar.matchAll(/\{ text: '([^']+)', link: '(\/[^']+)' \}/g)].map((m) => ({
    text: m[1],
    link: m[2],
  }));
  return pages.filter((p, i) => pages.findIndex((q) => q.link === p.link) === i);
}

/** The two files' contents for the docs folder `docsDir`. */
export function buildLlms(docsDir) {
  const pages = sidebarPages(readFileSync(join(docsDir, '.vitepress/config.ts'), 'utf8')).map(
    (p) => {
      const file = join(docsDir, `${p.link}.md`);
      const body = toPlainMarkdown(readFileSync(file, 'utf8'), file);
      const summary = body
        .split('\n\n')
        .find((b) => !b.startsWith('#') && !b.startsWith('**') && !b.startsWith('```'));
      return { ...p, body, summary: summary?.replace(/\s+/g, ' ').trim() ?? '' };
    },
  );
  const intro =
    '# ThemeGraft\n\n> A universal theme engine for web apps: DTCG design tokens validated against a contract, compiled to CSS variables (--tg-*) and switched at runtime. Packages: @themegraft/core, @themegraft/angular, @themegraft/cli, @themegraft/mcp, @themegraft/extract. MIT licensed.\n\nAssistants creating or editing a theme should use the MCP tools (create_theme, update_tokens) or follow the theme contract: see "Create themes with AI".';
  const index = `${intro}\n\n## Docs\n\n${pages
    .map((p) => `- [${p.text}](${p.link})${p.summary ? `: ${p.summary}` : ''}`)
    .join('\n')}\n\n## Optional\n\n- [Full documentation in one file](/llms-full.txt)\n`;
  const full = `${intro}\n\n${pages.map((p) => `<!-- ${p.link} -->\n\n${p.body}`).join('\n\n---\n\n')}\n`;
  return { index, full };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out');
  const out = resolve(i > 0 ? process.argv[i + 1] : join(root, 'apps/docs/public'));
  const { index, full } = buildLlms(join(root, 'apps/docs'));
  writeFileSync(join(out, 'llms.txt'), index);
  writeFileSync(join(out, 'llms-full.txt'), full);
  process.stderr.write(`Wrote ${join(out, 'llms.txt')} and llms-full.txt\n`);
}
