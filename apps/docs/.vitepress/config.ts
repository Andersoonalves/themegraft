import { readdirSync } from 'node:fs';
import { defineConfig, type HeadConfig } from 'vitepress';

// Official theme CSS, compiled into public/themegraft/themes by `pnpm run themes`.
const themeIds = readdirSync(new URL('../../../themes/', import.meta.url))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5));
// Open-license (SIL OFL 1.1) fonts used by the docs and named by the official themes.
const FONTS =
  'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400..700&family=Fira+Code:wght@400..600&family=Fraunces:opsz,wght@9..144,400..700&family=Geist+Mono:wght@400..600&family=Geist:wght@400..700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Instrument+Sans:wght@400..700&family=JetBrains+Mono:wght@400..600&family=Manrope:wght@400..800&family=Plus+Jakarta+Sans:wght@400..800&family=Space+Grotesk:wght@400..700&display=swap';

export default defineConfig({
  title: 'ThemeGraft',
  description:
    'A universal theme engine for web apps: DTCG design tokens compiled to CSS variables, switched at runtime.',
  lang: 'en-US',
  cleanUrls: true,
  head: [
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ['link', { rel: 'stylesheet', href: FONTS }],
    ...themeIds.map((id): HeadConfig => [
      'link',
      { rel: 'stylesheet', href: `/themegraft/themes/${id}.css` },
    ]),
  ],
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/introduction' },
      { text: 'Reference', link: '/reference/core' },
      { text: 'Roadmap', link: '/project/roadmap' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Introduction', link: '/guide/introduction' },
          { text: 'Getting started', link: '/guide/getting-started' },
          { text: 'Theme format', link: '/guide/theme-format' },
          { text: 'Theme contract', link: '/guide/contract' },
          { text: 'Creating a theme', link: '/guide/creating-a-theme' },
          { text: 'Modes, composition and scope', link: '/guide/modes-composition-scope' },
          { text: 'SSR and no flash', link: '/guide/ssr-and-no-flash' },
          { text: 'Let users personalize the theme', link: '/guide/personalize' },
          { text: 'Customize parts (axes)', link: '/guide/customize-parts' },
          { text: 'Colours, charts and colour vision', link: '/guide/colors' },
          { text: 'Playground', link: '/guide/playground' },
          { text: 'Theme from a website or image', link: '/guide/extract' },
          { text: 'Use from an AI assistant (MCP)', link: '/guide/mcp' },
          { text: 'Create themes with AI', link: '/guide/ai-authoring' },
        ],
      },
      {
        text: 'Integrations',
        items: [
          { text: 'Tailwind CSS', link: '/guide/tailwind' },
          { text: 'Angular Material', link: '/guide/angular-material' },
          { text: 'PrimeNG', link: '/guide/primeng' },
        ],
      },
      {
        text: 'API reference',
        items: [
          { text: '@themegraft/core', link: '/reference/core' },
          { text: '@themegraft/angular', link: '/reference/angular' },
        ],
      },
      {
        text: 'Project',
        items: [
          { text: 'Roadmap', link: '/project/roadmap' },
          { text: 'Contributing', link: '/project/contributing' },
        ],
      },
    ],
    search: { provider: 'local' },
    outline: [2, 3],
    footer: {
      message: 'Pre-alpha. Released under the MIT License.',
      copyright: '© ThemeGraft contributors',
    },
  },
});
