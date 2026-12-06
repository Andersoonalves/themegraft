import { antiFlashSnippet } from '@themegraft/core/snippet';
import { defineConfig } from 'vite';

// Must match the createRuntime options in src/main.ts.
const snippet = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'],
});

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'themegraft-snippet',
      transformIndexHtml: (html) =>
        html.replace('<!--themegraft-snippet-->', `<script>${snippet}</script>`),
    },
  ],
});
