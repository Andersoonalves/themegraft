// One brand colour in, a contract-complete theme out (ADR 0018). Deterministic and browser-safe:
// no zod, no DOM, so `@themegraft/core/personalize` can run it in the page on every pick.
import {
  BLACK,
  WHITE,
  bestText,
  contrastRatio,
  ensureContrast,
  isDark,
  fromOklch,
  mix,
  parseColor,
  readableOn,
  solidPair,
  toHex,
  toOklch,
  withLightness,
  type Rgb,
} from './color.js';
import { compileCss } from './compile.js';
import { deriveColors, readableOnAll } from './derived-colors.js';
import { CONTRAST_PAIRS, EXTENSION_KEY, THEME_ID_PATTERN, THEME_MODES } from './constants.js';
import type { ResolvedTheme, ThemeDocument, ThemeMode, TokenType } from './types.js';

/** Theme id `themeFromColor` and the personalizer use when none is given. */
export const CUSTOM_THEME_ID = 'custom';

/** How far `themeFromColor` pushes text from its background (ADR 0024). */
export type ThemeContrast = 'standard' | 'medium' | 'high';
/** Colour scheme style of a generated theme (ADR 0024). */
export type ThemeVariant = 'tonal' | 'vibrant' | 'neutral' | 'mono';

/** Contrast `themeFromColor` reaches for text pairs and for non-text pairs (focus, borders). */
export const THEME_CONTRAST_LEVELS = {
  standard: { text: 4.5, ui: 3 },
  medium: { text: 6, ui: 3 },
  high: { text: 7, ui: 4.5 },
} as const satisfies Record<ThemeContrast, { text: number; ui: number }>;
/** Allowed `variant` values, default first. */
export const THEME_VARIANTS = ['tonal', 'vibrant', 'neutral', 'mono'] as const;

export interface ThemeFromColorOptions {
  /** Theme id (lowercase `[a-z0-9-]`). Default `custom`. */
  id?: string;
  /** Display name. Default `Custom`. */
  name?: string;
  /**
   * Colour whose hue and tint the neutrals take (backgrounds, surfaces, borders, text), e.g. a
   * warm grey. Its chroma is capped at 0.04 so neutrals stay neutral. Default: a whisper of the
   * brand hue (`tonal`, `vibrant`) or pure grey (`neutral`, `mono`).
   */
  neutral?: string;
  /**
   * `standard` (default): WCAG 2.2 AA, 4.5:1 text, 3:1 focus ring. `medium`: 6:1 text. `high`:
   * 7:1 text (AAA), 4.5:1 focus ring, borders at 3:1 on surface and background.
   */
  contrast?: ThemeContrast;
  /**
   * `tonal` (default): the brand as given, faintly tinted neutrals. `vibrant`: richer brand and
   * accent, more tinted neutrals. `neutral`: muted brand on pure greys. `mono`: black/white
   * primary on pure greys (status colours keep their hues).
   */
  variant?: ThemeVariant;
  /** Multiplies the brand colour's chroma, 0 (grey) to 2. Default 1. */
  saturation?: number;
}

type Mode = ThemeMode;
type Pair = Record<Mode, unknown>;

const layer = (color: string, y: number, blur: number, spread = 0, inset = false) => ({
  color,
  offsetX: '0px',
  offsetY: `${y}px`,
  blur: `${blur}px`,
  spread: `${spread}px`,
  ...(inset ? { inset: true } : {}),
});
const RIM = layer('#ffffff0d', 1, 0, 0, true);
const NONE = layer('#00000000', 0, 0);

/** Everything but colour, as in the official `minimal` theme (a test keeps them in sync). */
const BASE: [path: string, type: TokenType, light: unknown, dark?: unknown][] = [
  ['font.family.body', 'fontFamily', ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif']],
  ['font.family.heading', 'fontFamily', ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif']],
  [
    'font.family.mono',
    'fontFamily',
    ['Geist Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
  ],
  ['font.size.sm', 'dimension', '0.8125rem'],
  ['font.size.md', 'dimension', '0.9375rem'],
  ['font.size.lg', 'dimension', '1.125rem'],
  ['font.size.xl', 'dimension', '1.5rem'],
  ['font.size.2xl', 'dimension', '2rem'],
  ['font.weight.regular', 'fontWeight', 400],
  ['font.weight.medium', 'fontWeight', 500],
  ['font.weight.bold', 'fontWeight', 600],
  ['font.weight.heading', 'fontWeight', 600],
  ['font.lineHeight.body', 'number', 1.55],
  ['font.lineHeight.heading', 'number', 1.15],
  ['font.tracking.heading', 'string', '-0.025em'],
  ['font.tracking.body', 'string', 'normal'],
  ['font.label.transform', 'string', 'none'],
  ['font.label.tracking', 'string', 'normal'],
  ['font.label.weight', 'fontWeight', 500],
  ['font.scale', 'number', 1],
  ['font.wordSpacing', 'string', 'normal'],
  ['radius.sm', 'dimension', '6px'],
  ['radius.md', 'dimension', '8px'],
  ['radius.lg', 'dimension', '12px'],
  ['radius.full', 'dimension', '9999px'],
  ['border.width.thin', 'dimension', '1px'],
  ['border.width.thick', 'dimension', '1.5px'],
  ['focus.width', 'dimension', '2px'],
  ['focus.offset', 'dimension', '3px'],
  ['control.height', 'dimension', '2.5rem'],
  ['control.heightSm', 'dimension', '2rem'],
  ...[4, 8, 12, 16, 24, 32, 48, 64].map(
    (v, i) => [`space.${i + 1}`, 'dimension', `${v}px`] as [string, TokenType, unknown],
  ),
  ['space.paragraph', 'dimension', '16px'],
  [
    'shadow.sm',
    'shadow',
    [layer('#1a1a170f', 1, 2), layer('#1a1a170a', 1, 1)],
    [layer('#0000002e', 1, 2), layer('#0000001f', 1, 1), RIM],
  ],
  [
    'shadow.md',
    'shadow',
    [layer('#1a1a170d', 1, 2), layer('#1a1a1712', 4, 8, -2), layer('#1a1a1714', 12, 24, -6)],
    [layer('#00000026', 1, 2), layer('#00000036', 4, 8, -2), layer('#0000003d', 12, 24, -6), RIM],
  ],
  [
    'shadow.lg',
    'shadow',
    [layer('#1a1a170d', 2, 4), layer('#1a1a171a', 12, 24, -6), layer('#1a1a1729', 32, 64, -16)],
    [
      layer('#00000026', 2, 4),
      layer('#0000004d', 12, 24, -6),
      layer('#0000007a', 32, 64, -16),
      RIM,
    ],
  ],
  ['motion.duration.fast', 'duration', '120ms'],
  ['motion.duration.base', 'duration', '200ms'],
  ['motion.easing.standard', 'cubicBezier', [0.2, 0, 0, 1]],
  ['motion.scale', 'number', 1],
  // Personality (ADR 0020). A `{color.*}` value takes that generated colour, in each mode.
  ['input.background', 'color', '{color.surface}'],
  ['input.foreground', 'color', '{color.surfaceForeground}'],
  ['input.border', 'color', '{color.border}'],
  ['input.borderWidth', 'dimension', '1px'],
  ['input.borderBottomWidth', 'dimension', '1px'],
  ['input.radius', 'dimension', '6px'],
  ['input.paddingX', 'dimension', '12px'],
  ['input.shadow', 'shadow', [NONE]],
  ['button.radius', 'dimension', '6px'],
  ['button.paddingX', 'dimension', '16px'],
  ['button.borderWidth', 'dimension', '1px'],
  ['button.fontWeight', 'fontWeight', 500],
  ['button.textTransform', 'string', 'none'],
  ['button.tracking', 'string', '-0.005em'],
  ['button.shadow', 'shadow', [NONE]],
  ['card.background', 'color', '{color.surface}'],
  ['card.border', 'color', '{color.border}'],
  ['card.borderWidth', 'dimension', '1px'],
  ['card.radius', 'dimension', '12px'],
  ['card.shadow', 'shadow', [NONE]],
  ['card.padding', 'dimension', '24px'],
  ['card.blur', 'dimension', '0px'],
  ['badge.radius', 'dimension', '6px'],
  ['badge.textTransform', 'string', 'none'],
  ['badge.fontWeight', 'fontWeight', 500],
  ['table.headerBackground', 'color', '{color.surface}'],
  ['table.stripe', 'color', '{color.surface}'],
  ['table.cellPaddingX', 'dimension', '16px'],
  ['table.cellPaddingY', 'dimension', '16px'],
  ['nav.itemRadius', 'dimension', '6px'],
  ['nav.activeBackground', 'color', '{color.muted}'],
  ['nav.activeForeground', 'color', '{color.foreground}'],
  ['nav.activeIndicator', 'color', '#00000000'],
  ['nav.width', 'dimension', '16rem'],
  ['nav.background', 'color', '{color.surface}'],
  ['nav.foreground', 'color', '{color.surfaceForeground}'],
  ['nav.mutedForeground', 'color', '{color.mutedForeground}'],
  ['nav.border', 'color', '{color.border}'],
  ['nav.hoverBackground', 'color', '{color.muted}'],
  ['nav.itemHeight', 'dimension', '2rem'],
  ['nav.itemPaddingX', 'dimension', '12px'],
];

const COLOR_ROLES = [
  'background',
  'foreground',
  'surface',
  'surfaceForeground',
  'muted',
  'mutedForeground',
  'border',
  'primary',
  'primaryForeground',
  'danger',
  'dangerForeground',
  'focusRing',
  'accent',
  'success',
  'successForeground',
  'warning',
  'warningForeground',
] as const;
type Role = (typeof COLOR_ROLES)[number];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const AA = 4.5;

interface Recipe {
  brand: Rgb;
  neutral: Rgb | undefined;
  contrast: ThemeContrast;
  variant: ThemeVariant;
  saturation: number;
}

function palette(r: Recipe, mode: Mode): Record<Role, Rgb> {
  const { l: brandL, h } = toOklch(r.brand);
  const c = toOklch(r.brand).c * r.saturation;
  const dark = mode === 'dark';
  const { text: T, ui: U } = THEME_CONTRAST_LEVELS[r.contrast];
  const tinted = r.variant === 'tonal' || r.variant === 'vibrant';
  // Neutrals carry a whisper of the brand hue (more in `vibrant`), never enough to read as a
  // colour of their own; or the hue of the `neutral` colour; or nothing.
  const ref = r.neutral && toOklch(r.neutral);
  const nh = ref ? ref.h : h;
  const n = ref
    ? Math.min(ref.c, 0.04)
    : !tinted
      ? 0
      : r.variant === 'vibrant'
        ? Math.min(c * 0.3, dark ? 0.035 : 0.025)
        : Math.min(c * 0.14, dark ? 0.02 : 0.014);
  const tone = (l: number, chroma: number, hue = nh) => fromOklch({ l, c: chroma, h: hue });
  const brandC =
    r.variant === 'vibrant' ? c * 1.3 : r.variant === 'neutral' ? Math.min(c, 0.06) : c;
  const brand = brandC === toOklch(r.brand).c ? r.brand : fromOklch({ l: brandL, c: brandC, h });
  // On dark backgrounds a deep brand colour would sink: lift it into a readable band.
  const base =
    r.variant === 'mono'
      ? tone(dark ? 0.92 : 0.24, n)
      : dark
        ? withLightness(brand, clamp(brandL, 0.62, 0.8))
        : brand;
  const [primary, primaryForeground] = solidPair(base, T);
  const [danger, dangerForeground] = solidPair(tone(dark ? 0.66 : 0.55, 0.2, 27), T);
  const [success, successForeground] = solidPair(tone(dark ? 0.72 : 0.52, 0.15, 150), T);
  const [warning, warningForeground] = solidPair(tone(dark ? 0.82 : 0.8, 0.16, 75), T);
  const accent =
    r.variant === 'mono'
      ? tone(dark ? 0.7 : 0.45, n)
      : tone(toOklch(primary).l, brandC, (h + (r.variant === 'vibrant' ? 60 : 40)) % 360);
  const roles = { primary, primaryForeground, danger, dangerForeground, focusRing: primary };
  const status = { accent, success, successForeground, warning, warningForeground };
  const p: Record<Role, Rgb> = dark
    ? {
        background: tone(0.16, n * 0.8),
        surface: tone(0.2, n),
        muted: tone(0.245, n),
        border: tone(0.31, n * 1.1),
        foreground: tone(0.96, n * 0.5),
        surfaceForeground: tone(0.96, n * 0.5),
        mutedForeground: tone(0.74, n),
        ...roles,
        ...status,
      }
    : {
        background: tone(0.985, n * 0.5),
        surface: n === 0 || !ref ? WHITE : tone(0.995, n * 0.3),
        muted: tone(0.955, n),
        border: tone(0.905, n * 1.2),
        foreground: tone(0.22, n * 1.5),
        surfaceForeground: tone(0.22, n * 1.5),
        mutedForeground: tone(0.5, n * 1.5),
        ...roles,
        ...status,
      };
  // Contract pairs (WCAG 2.2 AA, or the `contrast` level): move the text side; two passes settle
  // pairs that share it.
  for (let pass = 0; pass < 2; pass++) {
    for (const pair of CONTRAST_PAIRS) {
      const fg = pair.foreground.slice(6) as Role;
      const bg = pair.background.slice(6) as Role;
      p[fg] = ensureContrast(p[fg], p[bg], pair.min >= 4.5 ? T : U);
    }
    if (r.contrast === 'high') {
      p.border = ensureContrast(p.border, p.surface, 3);
      p.border = ensureContrast(p.border, p.background, 3);
    }
  }
  return p;
}

function recipeOf(brand: Rgb, options: ThemeFromColorOptions): Recipe {
  const neutral = options.neutral === undefined ? undefined : parseColor(options.neutral);
  if (options.neutral !== undefined && !neutral) {
    throw new TypeError(
      `neutral "${options.neutral}" is not a colour; use #rgb, #rrggbb or rgb().`,
    );
  }
  const contrast = options.contrast ?? 'standard';
  if (!Object.prototype.hasOwnProperty.call(THEME_CONTRAST_LEVELS, contrast)) {
    throw new TypeError(`Unknown contrast "${String(contrast)}"; use standard, medium or high.`);
  }
  const variant = options.variant ?? 'tonal';
  if (!(THEME_VARIANTS as readonly string[]).includes(variant)) {
    throw new TypeError(`Unknown variant "${String(variant)}"; use ${THEME_VARIANTS.join(', ')}.`);
  }
  const saturation = options.saturation ?? 1;
  if (typeof saturation !== 'number' || !(saturation >= 0 && saturation <= 2)) {
    throw new TypeError(`saturation must be a number from 0 to 2, not ${String(saturation)}.`);
  }
  return {
    brand: { ...brand, a: 1 },
    neutral: neutral && { ...neutral, a: 1 },
    contrast,
    variant,
    saturation,
  };
}

const derived = (p: Record<Role, Rgb>, contrast: ThemeContrast) =>
  deriveColors(
    Object.fromEntries(COLOR_ROLES.map((r) => [`color.${r}`, p[r]])),
    THEME_CONTRAST_LEVELS[contrast].text,
  );

function resolved(color: string, options: ThemeFromColorOptions): ResolvedTheme {
  const brand = parseColor(color);
  if (!brand) throw new TypeError(`"${color}" is not a colour; use #rgb, #rrggbb or rgb().`);
  const id = options.id ?? CUSTOM_THEME_ID;
  if (!THEME_ID_PATTERN.test(id)) throw new TypeError(`Invalid theme id "${id}".`);
  const recipe = recipeOf(brand, options);
  const colors = { light: palette(recipe, 'light'), dark: palette(recipe, 'dark') };
  // Optional roles (ADR 0021), computed as resolveTheme would for a theme that leaves them out.
  const extras = {
    light: derived(colors.light, recipe.contrast),
    dark: derived(colors.dark, recipe.contrast),
  };
  return {
    id,
    meta: {
      contract: '0.1',
      id,
      name: options.name ?? 'Custom',
      version: '1.0.0',
      tags: ['generated'],
      modes: [...THEME_MODES],
      defaultMode: 'light',
    },
    modes: [...THEME_MODES],
    defaultMode: 'light',
    tokens: [
      ...COLOR_ROLES.map((r) => ({
        path: `color.${r}`,
        type: 'color' as const,
        values: { light: toHex(colors.light[r]), dark: toHex(colors.dark[r]) },
      })),
      ...Object.keys(extras.light).map((path) => ({
        path,
        type: 'color' as const,
        values: { light: toHex(extras.light[path]!), dark: toHex(extras.dark[path]!) },
      })),
      ...BASE.map(([path, type, light, dark]) => {
        const role = typeof light === 'string' && /^\{color\.(\w+)\}$/.exec(light)?.[1];
        return {
          path,
          type,
          values: role
            ? { light: toHex(colors.light[role as Role]), dark: toHex(colors.dark[role as Role]) }
            : { light, dark: dark ?? light },
        };
      }),
    ],
  };
}

/** Sidebar tokens `navColorTokens` returns, in the order the `nav` axis `custom` preset reads them. */
export const NAV_COLOR_TOKENS = [
  'nav.background',
  'nav.foreground',
  'nav.mutedForeground',
  'nav.border',
  'nav.hoverBackground',
  'nav.activeBackground',
  'nav.activeForeground',
  'nav.activeIndicator',
] as const;
export type NavColorTokens = Record<(typeof NAV_COLOR_TOKENS)[number], string>;

/**
 * Sidebar colours for any background colour (ADR 0024): text, muted text, border, hover and
 * active item, all readable at WCAG AA (text and muted text on the background, the hover and the
 * active item; active text on the active item; indicator at 3:1). Same in light and dark mode.
 * Feed them to the `nav: custom` axis with `personalizer.setNavColor(hex)`.
 */
export function navColorTokens(color: string): NavColorTokens {
  const parsed = parseColor(color);
  if (!parsed) throw new TypeError(`"${color}" is not a colour; use #rgb, #rrggbb or rgb().`);
  const bg = { ...parsed, a: 1 };
  const soft = readableOn(bg);
  const fg = contrastRatio(soft, bg) >= AA ? soft : bestText(bg);
  // Hover and active items shade toward the text, or away from it on mid-tone colours where
  // that would cost the text its contrast.
  const shade = (t: number) => {
    const toward = mix(bg, fg, t);
    return contrastRatio(fg, toward) >= AA ? toward : mix(bg, isDark(fg) ? WHITE : BLACK, t);
  };
  const hover = shade(0.08);
  const active = shade(0.14);
  const softer = readableOnAll(mix(fg, bg, 0.28), [bg, hover]);
  // On mid-tone colours only the text itself reads: muted text then equals it.
  const muted = [bg, hover].every((b) => contrastRatio(softer, b) >= AA) ? softer : fg;
  return {
    'nav.background': toHex(bg),
    'nav.foreground': toHex(fg),
    'nav.mutedForeground': toHex(muted),
    'nav.border': toHex(mix(bg, fg, 0.12)),
    'nav.hoverBackground': toHex(hover),
    'nav.activeBackground': toHex(active),
    'nav.activeForeground': toHex(fg),
    'nav.activeIndicator': toHex(ensureContrast(fg, active, 3)),
  };
}

/**
 * Builds a contract-complete theme (light and dark) from one brand colour. Same input, same
 * output. Every contract contrast pair meets WCAG 2.2 AA in both modes; the brand colour is kept
 * as the primary whenever its text can read on it, and moved the least possible otherwise.
 */
export function themeFromColor(color: string, options: ThemeFromColorOptions = {}): ThemeDocument {
  const theme = resolved(color, options);
  const doc: Record<string, unknown> = {
    $schema: 'https://themegraft.dev/schema/theme-0.1.json',
    $description: `Generated from the brand colour ${toHex({ ...parseColor(color)!, a: 1 })}.`,
    $extensions: { [EXTENSION_KEY]: theme.meta },
  };
  for (const token of theme.tokens) {
    const { light, dark } = token.values as Pair;
    const segments = token.path.split('.');
    let group = doc;
    for (const s of segments.slice(0, -1)) group = (group[s] ??= {}) as Record<string, unknown>;
    group[segments.at(-1)!] = {
      $type: token.type,
      $value: light,
      ...(JSON.stringify(light) === JSON.stringify(dark)
        ? {}
        : { $extensions: { [EXTENSION_KEY]: { mode: { dark } } } }),
    };
  }
  return doc as unknown as ThemeDocument;
}

/** The CSS `compileCss` would give for `themeFromColor(color, options)`, without the validator. */
export function themeCssFromColor(color: string, options: ThemeFromColorOptions = {}): string {
  return compileCss(resolved(color, options), { minify: true });
}
