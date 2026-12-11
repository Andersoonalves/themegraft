import { resolve } from 'node:path';
import { antiFlashSnippet } from '@themegraft/core/snippet';
import { defineConfig } from 'vite';

// Must match the options given to createRuntime in main.js.
const snippet = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['ember', 'enterprise', 'grove', 'midnight', 'minimal', 'prism'],
});
// Must match the attributes of <tg-theme-picker> in picker.html (ADR 0025).
const pickerSnippet = antiFlashSnippet({
  defaultTheme: 'minimal',
  defaultMode: 'system',
  themes: ['minimal', 'midnight', 'ember', 'custom'],
  axes: true,
  customTheme: true,
  navColor: true,
  urlParam: 'tg',
});

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        picker: resolve(import.meta.dirname, 'picker.html'),
      },
    },
  },
  plugins: [
    {
      name: 'themegraft-snippet',
      transformIndexHtml: (html, ctx) =>
        html.replace(
          '<!--themegraft-snippet-->',
          `<script>${ctx.path.endsWith('picker.html') ? pickerSnippet : snippet}</script>`,
        ),
    },
  ],
});
