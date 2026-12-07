import tailwindcss from '@tailwindcss/vite';
import { antiFlashSnippet } from '@themegraft/core/snippet';
import { defineConfig } from 'vite';

// Must match the options given to createRuntime in main.js.
const snippet = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'],
});

export default defineConfig({
  base: './',
  plugins: [
    tailwindcss(),
    {
      name: 'themegraft-snippet',
      transformIndexHtml: (html) =>
        html.replace('<!--themegraft-snippet-->', `<script>${snippet}</script>`),
    },
  ],
});
