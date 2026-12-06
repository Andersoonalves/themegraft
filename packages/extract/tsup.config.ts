import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/palette.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  target: 'es2022',
  // Optional or heavy runtime pieces stay imports, resolved by the consumer.
  external: ['playwright', '@anthropic-ai/sdk', 'pngjs', 'jpeg-js'],
});
