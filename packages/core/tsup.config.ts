import { writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/runtime.ts',
    'src/snippet.ts',
    'src/color.ts',
    'src/personalize.ts',
    'src/settings.ts',
    'src/picker.ts',
    'src/themes.ts',
  ],
  format: ['esm'],
  dts: true,
  clean: true,
  target: 'es2022',
  // Emit the theme JSON Schema next to the bundles (exported as `@themegraft/core/schema.json`).
  async onSuccess() {
    const { themeJsonSchema } = await import('./src/schema.js');
    writeFileSync('dist/schema.json', `${JSON.stringify(themeJsonSchema(), null, 2)}\n`);
    // Customization axes stylesheet (ADR 0021), exported as `@themegraft/core/axes.css`.
    const { axesCss } = await import('./src/axes.js');
    writeFileSync('dist/axes.css', axesCss());
  },
});
