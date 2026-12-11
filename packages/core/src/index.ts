// Node-safe public API: no browser global is touched here (ADR 0009).
// DOM switching lives in `@themegraft/core/runtime`, the inline script in `@themegraft/core/snippet`.
export {
  CONTRAST_PAIRS,
  CUSTOM_STYLE_ID,
  DERIVED_TOKENS,
  EXTENSION_KEY,
  MODE_ATTRIBUTE,
  PREFIX,
  REQUIRED_TOKENS,
  STORAGE_KEYS,
  SUPPORTED_CONTRACTS,
  TEXT_TRANSFORMS,
  THEME_ATTRIBUTE,
  THEME_MODES,
  TOKEN_TYPES,
} from './constants.js';
export {
  CUSTOM_THEME_ID,
  themeCssFromColor,
  themeFromColor,
  type ThemeFromColorOptions,
} from './brand.js';
export {
  AXES,
  AXES_SENTINEL,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  axisValueCss,
  isAxisValue,
  sanitizeAxes,
  type AxisDefinition,
  type AxisName,
  type AxisPreset,
  type AxisSelection,
  type AxisValue,
} from './axes.js';
export { DERIVED_COLORS, deriveColors } from './derived-colors.js';
export { validateTheme, type ValidateOptions } from './validate.js';
export { resolveTheme, ThemeGraftError, type ResolveOptions } from './resolve.js';
export {
  compileCss,
  cssVarName,
  cssVariables,
  serializeValue,
  type CompileOptions,
} from './compile.js';
export {
  authorTheme,
  createTheme,
  diffThemes,
  patchTheme,
  standaloneTheme,
  type AuthorResult,
  type NewTheme,
  type ThemeDiff,
  type TokenPatch,
} from './author.js';
export {
  checkContrast,
  colorToRgb,
  fixContrastPairs,
  pairColors,
  type ContrastCheck,
  type ContrastFix,
} from './contrast.js';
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
  pushContrast,
  readableOn,
  toHex,
  toOklch,
  withLightness,
  type Rgb,
} from './color.js';
export type {
  IssueCode,
  ModePreference,
  ResolvedTheme,
  ResolvedToken,
  ThemeDocument,
  ThemeIssue,
  ThemeMeta,
  ThemeMode,
  TokenOverrides,
  TokenType,
  ValidationResult,
} from './types.js';
