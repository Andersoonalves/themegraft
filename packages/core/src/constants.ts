type TokenTypeName = (typeof TOKEN_TYPES)[number];

/** Prefix for CSS variables and attributes (ADR 0002). */
export const PREFIX = 'tg';

/** Key of the ThemeGraft data inside DTCG `$extensions` (ADR 0001). */
export const EXTENSION_KEY = 'dev.themegraft';

/** Attribute that selects a theme on `<html>` or on a scope element. */
export const THEME_ATTRIBUTE = `data-${PREFIX}-theme`;

/** Attribute that selects the resolved mode (`light` | `dark`). */
export const MODE_ATTRIBUTE = `data-${PREFIX}-mode`;

/**
 * Default `localStorage` keys for the persisted choice (ADR 0009); `brand` holds a generated theme
 * (ADR 0018), `nav` a custom sidebar colour (ADR 0024).
 */
export const STORAGE_KEYS = {
  theme: `${PREFIX}:theme`,
  mode: `${PREFIX}:mode`,
  brand: `${PREFIX}:brand`,
  axes: `${PREFIX}:axes`,
  nav: `${PREFIX}:nav`,
  presets: `${PREFIX}:presets`,
} as const;

/** Start of every settings code (ADR 0023); the digit is the format version. */
export const SETTINGS_CODE_PREFIX = 'tg1.';
/** Longest settings code read (a full code is about 250 characters). */
export const MAX_SETTINGS_CODE_LENGTH = 2048;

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

const NO_SHADOW = {
  color: '#00000000',
  offsetX: '0px',
  offsetY: '0px',
  blur: '0px',
  spread: '0px',
};

/** Allowed values of the `string` tokens that end up in `text-transform`. */
export const TEXT_TRANSFORMS = ['none', 'uppercase', 'lowercase', 'capitalize'] as const;

/**
 * Optional personality tokens (ADR 0020, docs/theme-contract.md §2a): typography roles, density,
 * borders, focus and component styles. A theme may set any of them; one it leaves out is added
 * with this default when every token the default references exists, so contract 0.1 themes
 * compile to the same variables as themes that set them. Defaults reference only required tokens
 * or earlier entries, and reproduce the look ThemeGraft apps had before these tokens existed.
 */
export const DERIVED_TOKENS: readonly { path: string; type: TokenTypeName; value: unknown }[] = [
  // Typography
  { path: 'font.weight.medium', type: 'fontWeight', value: 500 },
  { path: 'font.weight.heading', type: 'fontWeight', value: '{font.weight.bold}' },
  { path: 'font.lineHeight.heading', type: 'number', value: 1.2 },
  { path: 'font.tracking.heading', type: 'string', value: 'normal' },
  { path: 'font.label.transform', type: 'string', value: 'uppercase' },
  { path: 'font.label.tracking', type: 'string', value: '0.06em' },
  { path: 'font.label.weight', type: 'fontWeight', value: '{font.weight.medium}' },
  // Reading (ADR 0022): text size multiplier and body text spacing (WCAG 1.4.12 targets)
  { path: 'font.scale', type: 'number', value: 1 },
  { path: 'font.tracking.body', type: 'string', value: 'normal' },
  { path: 'font.wordSpacing', type: 'string', value: 'normal' },
  { path: 'space.paragraph', type: 'dimension', value: '{space.4}' },
  { path: 'motion.scale', type: 'number', value: 1 },
  // Shape, borders, focus, density
  { path: 'radius.full', type: 'dimension', value: '9999px' },
  { path: 'border.width.thin', type: 'dimension', value: '1px' },
  { path: 'border.width.thick', type: 'dimension', value: '2px' },
  { path: 'focus.width', type: 'dimension', value: '2px' },
  { path: 'focus.offset', type: 'dimension', value: '2px' },
  { path: 'control.height', type: 'dimension', value: '2.5rem' },
  { path: 'control.heightSm', type: 'dimension', value: '2rem' },
  // Inputs: outlined by default; filled = background + no border, underlined = bottom border only
  { path: 'input.background', type: 'color', value: '{color.surface}' },
  { path: 'input.foreground', type: 'color', value: '{color.surfaceForeground}' },
  { path: 'input.border', type: 'color', value: '{color.border}' },
  { path: 'input.borderWidth', type: 'dimension', value: '{border.width.thin}' },
  { path: 'input.borderBottomWidth', type: 'dimension', value: '{input.borderWidth}' },
  { path: 'input.radius', type: 'dimension', value: '{radius.md}' },
  { path: 'input.paddingX', type: 'dimension', value: '{space.3}' },
  { path: 'input.shadow', type: 'shadow', value: NO_SHADOW },
  // Buttons
  { path: 'button.radius', type: 'dimension', value: '{radius.md}' },
  { path: 'button.paddingX', type: 'dimension', value: '{space.4}' },
  { path: 'button.borderWidth', type: 'dimension', value: '{border.width.thin}' },
  { path: 'button.fontWeight', type: 'fontWeight', value: '{font.weight.medium}' },
  { path: 'button.textTransform', type: 'string', value: 'none' },
  { path: 'button.tracking', type: 'string', value: 'normal' },
  { path: 'button.shadow', type: 'shadow', value: '{shadow.sm}' },
  // Cards: bordered + small shadow by default; flat, elevated and glass are token choices
  { path: 'card.background', type: 'color', value: '{color.surface}' },
  { path: 'card.border', type: 'color', value: '{color.border}' },
  { path: 'card.borderWidth', type: 'dimension', value: '{border.width.thin}' },
  { path: 'card.radius', type: 'dimension', value: '{radius.lg}' },
  { path: 'card.shadow', type: 'shadow', value: '{shadow.sm}' },
  { path: 'card.padding', type: 'dimension', value: '{space.4}' },
  { path: 'card.blur', type: 'dimension', value: '0px' },
  // Badges, tables, navigation
  { path: 'badge.radius', type: 'dimension', value: '{radius.full}' },
  { path: 'badge.textTransform', type: 'string', value: 'none' },
  { path: 'badge.fontWeight', type: 'fontWeight', value: '{font.weight.medium}' },
  { path: 'table.headerBackground', type: 'color', value: '{color.muted}' },
  { path: 'table.stripe', type: 'color', value: '{color.surface}' },
  { path: 'table.cellPaddingX', type: 'dimension', value: '{space.4}' },
  { path: 'table.cellPaddingY', type: 'dimension', value: '{space.3}' },
  { path: 'nav.itemRadius', type: 'dimension', value: '{radius.md}' },
  { path: 'nav.activeBackground', type: 'color', value: '{color.surface}' },
  { path: 'nav.activeForeground', type: 'color', value: '{color.surfaceForeground}' },
  { path: 'nav.activeIndicator', type: 'color', value: '{color.primary}' },
  // App shell / sidebar (ADR 0021)
  { path: 'nav.width', type: 'dimension', value: '16rem' },
  { path: 'nav.background', type: 'color', value: '{color.surface}' },
  { path: 'nav.foreground', type: 'color', value: '{color.surfaceForeground}' },
  { path: 'nav.mutedForeground', type: 'color', value: '{color.mutedForeground}' },
  { path: 'nav.border', type: 'color', value: '{color.border}' },
  { path: 'nav.hoverBackground', type: 'color', value: '{color.muted}' },
  { path: 'nav.itemHeight', type: 'dimension', value: '{control.heightSm}' },
  { path: 'nav.itemPaddingX', type: 'dimension', value: '{space.3}' },
];

/** `string` tokens of `DERIVED_TOKENS` that must hold one of `TEXT_TRANSFORMS`. */
export const TEXT_TRANSFORM_TOKENS = [
  'font.label.transform',
  'button.textTransform',
  'badge.textTransform',
] as const;
