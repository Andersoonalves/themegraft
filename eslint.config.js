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
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { 'no-restricted-exports': ['error', { restrictDefaultExports: { direct: true } }] },
  },
  // Config files conventionally use default exports.
  {
    files: ['**/*.config.{js,ts,mjs}'],
    rules: { 'no-restricted-exports': 'off' },
  },
);
