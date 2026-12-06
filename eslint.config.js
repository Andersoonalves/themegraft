import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/dist-themes/**',
      '**/coverage/**',
      '**/.angular/**',
      '**/public/themegraft/**',
      '**/out-tsc/**',
      '**/.vitepress/cache/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { 'no-restricted-exports': ['error', { restrictDefaultExports: { direct: true } }] },
  },
  // Config files and the VitePress theme entry conventionally use default exports.
  {
    files: ['**/*.config.{js,ts,mjs}', '**/.vitepress/config.ts', '**/.vitepress/theme/index.ts'],
    rules: { 'no-restricted-exports': 'off' },
  },
);
