/** Prefix for CSS variables and attributes (ADR 0002). */
export const PREFIX = 'tg';

/** Key of the ThemeGraft data inside DTCG `$extensions` (ADR 0001). */
export const EXTENSION_KEY = 'dev.themegraft';

/** Attribute that selects a theme on `<html>` or on a scope element. */
export const THEME_ATTRIBUTE = `data-${PREFIX}-theme`;

/** Attribute that selects the resolved mode (`light` | `dark`). */
export const MODE_ATTRIBUTE = `data-${PREFIX}-mode`;

/** Default `localStorage` keys for the persisted choice (ADR 0009); `brand` holds a generated theme (ADR 0018). */
export const STORAGE_KEYS = {
  theme: `${PREFIX}:theme`,
  mode: `${PREFIX}:mode`,
  brand: `${PREFIX}:brand`,
} as const;

/** `id` of the `<style>` holding a theme generated from a brand colour (ADR 0018). */
export const CUSTOM_STYLE_ID = `${PREFIX}-custom-theme`;

/** Contract versions this core can validate. */
export const SUPPORTED_CONTRACTS = ['0.1'] as const;

/** Modes a theme may declare in v0.1 (ADR 0011). */
export const THEME_MODES = ['light', 'dark'] as const;

/** Theme ids are lowercase `[a-z0-9-]` (ADR 0002). */
export const THEME_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** DTCG named font weights and their numeric values. */
export const FONT_WEIGHT_NAMES = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
} as const;

/** DTCG `$type` values supported in v0.1 (ADR 0001). */
export const TOKEN_TYPES = [
  'color',
  'dimension',
  'fontFamily',
  'fontWeight',
  'duration',
  'cubicBezier',
  'number',
  'shadow',
  'string',
] as const;

/** Tokens a level-1 (contract complete) theme must define (docs/theme-contract.md §2). */
export const REQUIRED_TOKENS = [
  'color.background',
  'color.foreground',
  'color.surface',
  'color.surfaceForeground',
  'color.muted',
  'color.mutedForeground',
  'color.border',
  'color.primary',
  'color.primaryForeground',
  'color.danger',
  'color.dangerForeground',
  'color.focusRing',
  'font.family.body',
  'font.family.heading',
  'font.family.mono',
  'font.size.sm',
  'font.size.md',
  'font.size.lg',
  'font.weight.regular',
  'font.weight.bold',
  'font.lineHeight.body',
  'radius.sm',
  'radius.md',
  'radius.lg',
  'space.1',
  'space.2',
  'space.3',
  'space.4',
  'space.5',
  'space.6',
  'space.7',
  'space.8',
  'shadow.sm',
  'shadow.md',
  'motion.duration.fast',
  'motion.duration.base',
  'motion.easing.standard',
] as const;

/**
 * Foreground/background pairs that must meet WCAG 2.2 AA for level 2 (docs/theme-contract.md §4).
 * `min` is the contrast ratio required.
 */
export const CONTRAST_PAIRS = [
  { foreground: 'color.foreground', background: 'color.background', min: 4.5 },
  { foreground: 'color.surfaceForeground', background: 'color.surface', min: 4.5 },
  { foreground: 'color.mutedForeground', background: 'color.muted', min: 4.5 },
  { foreground: 'color.mutedForeground', background: 'color.background', min: 4.5 },
  { foreground: 'color.primaryForeground', background: 'color.primary', min: 4.5 },
  { foreground: 'color.dangerForeground', background: 'color.danger', min: 4.5 },
  { foreground: 'color.focusRing', background: 'color.background', min: 3 },
] as const;
