import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'ThemeGraft',
  description:
    'A universal theme engine for web apps: DTCG design tokens compiled to CSS variables, switched at runtime.',
  lang: 'en-US',
  cleanUrls: true,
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
          { text: 'Playground', link: '/guide/playground' },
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
