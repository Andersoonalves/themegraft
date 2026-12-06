// Browser-safe entry (`@themegraft/extract/palette`): the heuristics without Node, Playwright or
// image decoding. A playground can pass canvas pixels to `quantize` and build a theme here.
export {
  BLACK,
  WHITE,
  chroma,
  composite,
  contrastRatio,
  deltaE,
  fromOklch,
  isDark,
  luminance,
  mix,
  parseColor,
  readableOn,
  toHex,
  toOklch,
  withLightness,
  type Rgb,
} from './color.js';
export { mergeSwatches, quantize, type QuantizeOptions, type Swatch } from './quantize.js';
export { imageObservations, observationsFromPalette, themeFromPixels } from './image.js';
export {
  collectPageSample,
  observationsFromPage,
  parseBoxShadow,
  type ElementRole,
  type ElementSample,
  type PageSample,
} from './page.js';
export {
  buildTheme,
  cleanFontStack,
  DEFAULT_BASE,
  fixContrast,
  pushContrast,
  slugify,
  summarizeExtraction,
  type SourceInfo,
} from './build.js';
export {
  COLOR_ROLES,
  type AiReport,
  type BuildOptions,
  type ColorRole,
  type ContrastAdjustment,
  type ExtractReport,
  type ExtractResult,
  type Finding,
  type Observations,
  type ShadowLayer,
  type TokenReport,
} from './types.js';
