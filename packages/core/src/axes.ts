// Customization axes (ADRs 0021, 0022): independent parts of the look (density, corners, typeface,
// buttons, inputs, cards, navigation, badges, tables) that an app or its users switch at runtime,
// on top of any theme, with `data-tg-<axis>="<preset>"`. Each preset only rewrites the CSS
// variables of its part, in terms of the active theme's own variables. Browser-safe, no DOM.
import { PREFIX, THEME_ATTRIBUTE } from './constants.js';
import { cssVarName } from './compile.js';
import { VISION_ROLES } from './derived-colors.js';

/** One preset: token path → CSS value. `{path}` becomes `var(--tg-path)` of the active theme. */
export type AxisPreset = Readonly<Record<string, string>>;

/** Where an axis sits in the picker's "Customize" section (ADR 0025). */
export type AxisGroup = 'accessibility' | 'style' | 'components';

/** Picker groups, in display order. */
export const AXIS_GROUPS: readonly AxisGroup[] = ['accessibility', 'style', 'components'];

export interface AxisDefinition {
  /** Human label (English) for pickers. */
  readonly label: string;
  /** Picker group; a new axis lands in its group without picker changes. */
  readonly group: AxisGroup;
  /** Preset id → human label, in display order. */
  readonly values: Readonly<Record<string, string>>;
  /** Preset id → the tokens it sets. An empty preset keeps what the theme defines. */
  readonly presets: Readonly<Record<string, AxisPreset>>;
  /**
   * The `system` value: applies `preset` only while the media query matches, so it follows the
   * operating system setting without JavaScript.
   */
  readonly system?: { readonly media: string; readonly preset: string };
}

const v = (path: string, fallback?: string) =>
  `var(${cssVarName(path)}${fallback === undefined ? '' : `, ${fallback}`})`;
// Colours added in ADR 0021; CSS compiled by an older core does not have them.
const INVERSE_SURFACE = v('color.inverseSurface', '{color.foreground}');
const INVERSE_FOREGROUND = v('color.inverseForeground', '{color.background}');
const SURFACE_2 = v('color.surface2', '{color.muted}');
const mixIn = (color: string, pct: number, base: string) =>
  `color-mix(in oklab, ${color} ${pct}%, ${base})`;

const radii = (sm: string, md: string, lg: string): AxisPreset => ({
  'radius.sm': sm,
  'radius.md': md,
  'radius.lg': lg,
  'button.radius': '{radius.md}',
  'input.radius': '{radius.md}',
  'card.radius': '{radius.lg}',
  'nav.itemRadius': '{radius.md}',
});

// A preset never references the variable it sets (that would be a CSS cycle): leave it out.
const fonts = (heading: string, body?: string): AxisPreset => ({
  ...(body ? { 'font.family.body': body } : {}),
  'font.family.heading': heading,
});
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SERIF = 'ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
const MONO = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';
// Only the family name: the app loads the font (OFL, Braille Institute); the system stack is the fallback.
const LEGIBLE = `"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", ${SANS}`;

// Shadow layers are black at low alpha so they also read as depth in dark mode.
const shadows = (sm: string, md: string, card: string): AxisPreset => ({
  'shadow.sm': sm,
  'shadow.md': md,
  'button.shadow': sm === 'none' ? 'none' : '{shadow.sm}',
  'card.shadow': card,
});

const density = (
  height: string,
  heightSm: string,
  inputX: string,
  buttonX: string,
  card: string,
  cellY: string,
  cellX: string,
  navX: string,
): AxisPreset => ({
  'control.height': height,
  'control.heightSm': heightSm,
  'input.paddingX': inputX,
  'button.paddingX': buttonX,
  'card.padding': card,
  'table.cellPaddingY': cellY,
  'table.cellPaddingX': cellX,
  'nav.itemHeight': heightSm,
  'nav.itemPaddingX': navX,
});

const nav = (
  background: string,
  foreground: string,
  muted: string,
  border: string,
  hover: string,
  active: string,
  activeForeground: string,
  indicator: string,
): AxisPreset => ({
  'nav.background': background,
  'nav.foreground': foreground,
  'nav.mutedForeground': muted,
  'nav.border': border,
  'nav.hoverBackground': hover,
  'nav.activeBackground': active,
  'nav.activeForeground': activeForeground,
  'nav.activeIndicator': indicator,
});

/**
 * Variable the `nav: custom` preset reads for a sidebar token (`nav.background` →
 * `--tg-nav-custom-background`). `personalizer.setNavColor` sets them (ADR 0024).
 */
export const navCustomVar = (path: string): string =>
  `--${PREFIX}-nav-custom-${cssVarName(path).slice(`--${PREFIX}-nav-`.length)}`;
const custom = (path: string, fallback: string) => `var(${navCustomVar(path)}, ${fallback})`;

const vision = (variant: string): AxisPreset =>
  Object.fromEntries(VISION_ROLES.map((role) => [`color.${role}`, `{color.${variant}.${role}}`]));

/**
 * The axes and their presets. CSS order follows this order, so a part axis (`button`) wins over
 * a global one (`radius`) when both set the same variable.
 */
export const AXES = {
  density: {
    label: 'Density',
    group: 'style',
    values: { compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious' },
    presets: {
      compact: density(
        '2rem',
        '1.75rem',
        '{space.2}',
        '{space.3}',
        '{space.3}',
        '{space.1}',
        '{space.3}',
        '{space.2}',
      ),
      comfortable: density(
        '2.5rem',
        '2rem',
        '{space.3}',
        '{space.4}',
        '{space.4}',
        '{space.3}',
        '{space.4}',
        '{space.3}',
      ),
      spacious: density(
        '3rem',
        '2.5rem',
        '{space.4}',
        '{space.5}',
        '{space.6}',
        '{space.4}',
        '{space.5}',
        '{space.4}',
      ),
    },
  },
  radius: {
    label: 'Corners',
    group: 'style',
    values: { sharp: 'Sharp', subtle: 'Subtle', rounded: 'Rounded', round: 'Round' },
    presets: {
      sharp: { ...radii('0px', '0px', '0px'), 'badge.radius': '0px' },
      subtle: radii('2px', '4px', '6px'),
      rounded: radii('6px', '10px', '14px'),
      round: radii('10px', '16px', '24px'),
    },
  },
  text: {
    label: 'Text size',
    group: 'accessibility',
    values: { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' },
    // The compiler writes every `font.size.*` as `calc(size * var(--tg-font-scale, 1))`.
    presets: {
      sm: { 'font.scale': '0.875' },
      md: { 'font.scale': '1' },
      lg: { 'font.scale': '1.125' },
      xl: { 'font.scale': '1.25' },
    },
  },
  font: {
    label: 'Typeface',
    group: 'style',
    values: {
      system: 'System',
      serif: 'Serif',
      editorial: 'Editorial',
      mono: 'Mono',
      legible: 'Legible',
    },
    presets: {
      system: fonts(SANS, SANS),
      serif: fonts(SERIF, SERIF),
      editorial: fonts(SERIF),
      mono: fonts(MONO),
      legible: fonts(LEGIBLE, LEGIBLE),
    },
  },
  spacing: {
    label: 'Text spacing',
    group: 'accessibility',
    values: { normal: 'Normal', relaxed: 'Relaxed' },
    presets: {
      normal: {
        'font.tracking.body': 'normal',
        'font.wordSpacing': 'normal',
        'space.paragraph': '{space.4}',
      },
      // WCAG 1.4.12 text spacing: line ≥ 1.5 (1.7 never tightens an official theme), letter
      // 0.12em, word 0.16em, paragraph 2em.
      relaxed: {
        'font.lineHeight.body': '1.7',
        'font.tracking.body': '0.12em',
        'font.wordSpacing': '0.16em',
        'space.paragraph': '2em',
      },
    },
  },
  shadow: {
    label: 'Shadows',
    group: 'style',
    values: { none: 'None', soft: 'Soft', strong: 'Strong' },
    presets: {
      none: shadows('none', 'none', 'none'),
      soft: shadows('0 1px 2px rgb(0 0 0 / 0.06)', '0 4px 14px rgb(0 0 0 / 0.08)', '{shadow.sm}'),
      strong: shadows(
        '0 1px 3px rgb(0 0 0 / 0.2), 0 1px 2px rgb(0 0 0 / 0.12)',
        '0 12px 32px rgb(0 0 0 / 0.24), 0 4px 8px rgb(0 0 0 / 0.12)',
        '{shadow.md}',
      ),
    },
  },
  border: {
    label: 'Borders',
    group: 'style',
    values: { none: 'None', hairline: 'Hairline', strong: 'Strong' },
    // Field borders are kept: a form field needs a visible boundary (WCAG 1.4.11).
    presets: {
      none: {
        'card.border': 'transparent',
        'card.borderWidth': '0px',
        'button.borderWidth': '0px',
        'nav.border': 'transparent',
      },
      hairline: {
        'border.width.thin': '1px',
        'border.width.thick': '1px',
        'card.borderWidth': '{border.width.thin}',
        'button.borderWidth': '{border.width.thin}',
      },
      strong: {
        'border.width.thin': '2px',
        'border.width.thick': '3px',
        'color.border': mixIn('{color.foreground}', 40, '{color.background}'),
        'input.border': '{color.border}',
        'card.border': '{color.border}',
        'card.borderWidth': '{border.width.thin}',
        'button.borderWidth': '{border.width.thin}',
        'nav.border': '{color.border}',
      },
    },
  },
  focus: {
    label: 'Focus ring',
    group: 'accessibility',
    values: { subtle: 'Subtle', ring: 'Ring', bold: 'Bold' },
    presets: {
      subtle: { 'focus.width': '1px', 'focus.offset': '1px' },
      ring: { 'focus.width': '2px', 'focus.offset': '2px' },
      bold: { 'focus.width': '3px', 'focus.offset': '3px' },
    },
  },
  motion: {
    label: 'Motion',
    group: 'accessibility',
    values: { full: 'Full', reduced: 'Reduced', none: 'None', system: 'System' },
    // The compiler writes every `motion.duration.*` as `calc(duration * var(--tg-motion-scale, 1))`.
    presets: {
      full: { 'motion.scale': '1' },
      reduced: { 'motion.scale': '0.4' },
      none: { 'motion.scale': '0' },
      system: {},
    },
    system: { media: '(prefers-reduced-motion: reduce)', preset: 'none' },
  },
  button: {
    label: 'Buttons',
    group: 'components',
    values: { rounded: 'Rounded', pill: 'Pill', square: 'Square', caps: 'Caps' },
    presets: {
      rounded: {
        'button.radius': '{radius.md}',
        'button.textTransform': 'none',
        'button.tracking': 'normal',
      },
      pill: {
        'button.radius': '{radius.full}',
        'button.textTransform': 'none',
        'button.tracking': 'normal',
      },
      square: {
        'button.radius': '0px',
        'button.textTransform': 'none',
        'button.tracking': 'normal',
      },
      caps: {
        'button.radius': '{radius.sm}',
        'button.textTransform': 'uppercase',
        'button.tracking': '0.08em',
        'button.fontWeight': '{font.weight.bold}',
      },
    },
  },
  input: {
    label: 'Fields',
    group: 'components',
    values: { outlined: 'Outlined', filled: 'Filled', underlined: 'Underlined' },
    presets: {
      outlined: {
        'input.background': '{color.surface}',
        'input.foreground': '{color.surfaceForeground}',
        'input.border': '{color.border}',
        'input.borderWidth': '{border.width.thin}',
        'input.borderBottomWidth': '{border.width.thin}',
        'input.radius': '{radius.md}',
        'input.shadow': 'none',
      },
      filled: {
        'input.background': '{color.muted}',
        'input.foreground': '{color.foreground}',
        'input.border': 'transparent',
        'input.borderWidth': '{border.width.thin}',
        'input.borderBottomWidth': '{border.width.thin}',
        'input.radius': '{radius.md}',
        'input.shadow': 'none',
      },
      underlined: {
        'input.background': 'transparent',
        'input.foreground': '{color.foreground}',
        'input.border': '{color.border}',
        'input.borderWidth': '0px',
        'input.borderBottomWidth': '{border.width.thick}',
        'input.radius': '0px',
        'input.shadow': 'none',
      },
    },
  },
  card: {
    label: 'Cards',
    group: 'components',
    values: { bordered: 'Bordered', flat: 'Flat', elevated: 'Elevated', glass: 'Glass' },
    presets: {
      bordered: {
        'card.background': '{color.surface}',
        'card.border': '{color.border}',
        'card.borderWidth': '{border.width.thin}',
        'card.shadow': 'none',
        'card.blur': '0px',
      },
      flat: {
        'card.background': SURFACE_2,
        'card.border': 'transparent',
        'card.borderWidth': '0px',
        'card.shadow': 'none',
        'card.blur': '0px',
      },
      elevated: {
        'card.background': '{color.surface}',
        'card.border': 'transparent',
        'card.borderWidth': '0px',
        'card.shadow': '{shadow.md}',
        'card.blur': '0px',
      },
      glass: {
        'card.background': mixIn('{color.surface}', 72, 'transparent'),
        'card.border': mixIn('{color.border}', 60, 'transparent'),
        'card.borderWidth': '{border.width.thin}',
        'card.shadow': '{shadow.md}',
        'card.blur': '14px',
      },
    },
  },
  nav: {
    label: 'Sidebar',
    group: 'components',
    values: {
      surface: 'Surface',
      tinted: 'Tinted',
      inverse: 'Inverse',
      brand: 'Brand',
      custom: 'Custom colour',
    },
    presets: {
      surface: nav(
        '{color.surface}',
        '{color.surfaceForeground}',
        '{color.mutedForeground}',
        '{color.border}',
        '{color.muted}',
        '{color.muted}',
        '{color.foreground}',
        '{color.primary}',
      ),
      tinted: nav(
        mixIn('{color.primary}', 7, '{color.surface}'),
        '{color.surfaceForeground}',
        '{color.mutedForeground}',
        mixIn('{color.primary}', 14, '{color.border}'),
        mixIn('{color.primary}', 12, '{color.surface}'),
        mixIn('{color.primary}', 18, '{color.surface}'),
        '{color.foreground}',
        '{color.primary}',
      ),
      inverse: nav(
        INVERSE_SURFACE,
        INVERSE_FOREGROUND,
        mixIn(INVERSE_FOREGROUND, 80, INVERSE_SURFACE),
        'transparent',
        mixIn(INVERSE_FOREGROUND, 10, INVERSE_SURFACE),
        mixIn(INVERSE_FOREGROUND, 16, INVERSE_SURFACE),
        INVERSE_FOREGROUND,
        INVERSE_FOREGROUND,
      ),
      brand: nav(
        '{color.primary}',
        '{color.primaryForeground}',
        mixIn('{color.primaryForeground}', 85, '{color.primary}'),
        'transparent',
        mixIn('{color.primaryForeground}', 12, '{color.primary}'),
        mixIn('{color.primaryForeground}', 20, '{color.primary}'),
        '{color.primaryForeground}',
        '{color.primaryForeground}',
      ),
      // Colours from `navColorTokens(hex)`, set at runtime; the surface look until then.
      custom: nav(
        custom('nav.background', '{color.surface}'),
        custom('nav.foreground', '{color.surfaceForeground}'),
        custom('nav.mutedForeground', '{color.mutedForeground}'),
        custom('nav.border', '{color.border}'),
        custom('nav.hoverBackground', '{color.muted}'),
        custom('nav.activeBackground', '{color.muted}'),
        custom('nav.activeForeground', '{color.foreground}'),
        custom('nav.activeIndicator', '{color.primary}'),
      ),
    },
  },
  badge: {
    label: 'Badges',
    group: 'components',
    values: { pill: 'Pill', rounded: 'Rounded', caps: 'Caps' },
    presets: {
      pill: { 'badge.radius': '{radius.full}', 'badge.textTransform': 'none' },
      rounded: { 'badge.radius': '{radius.sm}', 'badge.textTransform': 'none' },
      caps: {
        'badge.radius': '{radius.sm}',
        'badge.textTransform': 'uppercase',
        'badge.fontWeight': '{font.weight.bold}',
      },
    },
  },
  table: {
    label: 'Tables',
    group: 'components',
    values: { plain: 'Plain', headed: 'Headed', striped: 'Striped' },
    presets: {
      plain: { 'table.headerBackground': 'transparent', 'table.stripe': 'transparent' },
      headed: { 'table.headerBackground': '{color.muted}', 'table.stripe': 'transparent' },
      striped: { 'table.headerBackground': '{color.muted}', 'table.stripe': SURFACE_2 },
    },
  },
  // Colour vision (ADR 0024): status colours and chart order that stay distinct for people with
  // a colour-vision deficiency. Needs theme CSS compiled by a core that computes them.
  vision: {
    label: 'Colour vision',
    group: 'accessibility',
    values: {
      default: 'Default',
      'protan-deutan': 'Red-green safe (protan/deutan)',
      tritan: 'Blue-yellow safe (tritan)',
    },
    presets: {
      default: {},
      'protan-deutan': vision('protanDeutan'),
      tritan: vision('tritan'),
    },
  },
  // Last, so more contrast wins over the part axes (a glass card turns solid and outlined).
  contrast: {
    label: 'Contrast',
    group: 'accessibility',
    values: { standard: 'Standard', more: 'More', system: 'System' },
    presets: {
      standard: {},
      more: {
        'color.mutedForeground': mixIn('{color.foreground}', 82, '{color.background}'),
        'color.text2': mixIn('{color.foreground}', 90, '{color.background}'),
        'color.text3': mixIn('{color.foreground}', 82, '{color.background}'),
        'color.border': mixIn('{color.foreground}', 55, '{color.background}'),
        'input.border': '{color.border}',
        'card.background': '{color.surface}',
        'card.border': '{color.border}',
        'card.borderWidth': '{border.width.thin}',
        'card.blur': '0px',
        'focus.width': '3px',
        'focus.offset': '2px',
      },
      system: {},
    },
    system: { media: '(prefers-contrast: more)', preset: 'more' },
  },
} as const satisfies Record<string, AxisDefinition>;

export type AxisName = keyof typeof AXES;
/** Preset ids of each axis. */
export type AxisValue<A extends AxisName = AxisName> = keyof (typeof AXES)[A]['values'] & string;
/** A choice per axis; an axis left out keeps what the theme defines. */
export type AxisSelection = { [A in AxisName]?: AxisValue<A> };

/** Axis names in CSS (and picker) order. */
export const AXIS_NAMES = Object.keys(AXES) as AxisName[];

/** `density` → `data-tg-density`. */
export const axisAttribute = (axis: AxisName): string => `data-${PREFIX}-${axis}`;

/** True when `value` is a preset of `axis`. */
export function isAxisValue<A extends AxisName>(axis: A, value: unknown): value is AxisValue<A> {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(AXES, axis) &&
    Object.prototype.hasOwnProperty.call(AXES[axis].values, value)
  );
}

/** Keeps only known axes with known presets (for stored or user-given selections). */
export function sanitizeAxes(input: unknown): AxisSelection {
  const out: Record<string, string> = {};
  if (typeof input !== 'object' || input === null) return out;
  for (const axis of AXIS_NAMES) {
    const value = (input as Record<string, unknown>)[axis];
    if (isAxisValue(axis, value)) out[axis] = value;
  }
  return out as AxisSelection;
}

/** `{radius.md}` → `var(--tg-radius-md)`; everything else is kept as CSS. */
export const axisValueCss = (value: string): string =>
  value.replace(/\{([A-Za-z0-9_.-]+)\}/g, (_, path: string) => v(path));

/** Custom property the axes stylesheet sets on `:root`, so a runtime can tell it is loaded. */
export const AXES_SENTINEL = `--${PREFIX}-axes`;

/**
 * The stylesheet for every axis preset. A preset applies to the element carrying the attribute
 * and to every theme scope inside it that does not choose that axis itself. Selectors weigh
 * (0,3,0), more than a compiled theme's (0,2,0) mode block, so an axis wins over any theme in
 * any mode whatever the stylesheet order. A `system` value is the same rule inside its media
 * query. The sheet ends with fallbacks for reduced transparency and forced colours.
 */
export function axesCss(options: { minify?: boolean } = {}): string {
  const nl = options.minify ? '' : '\n';
  const sp = options.minify ? '' : ' ';
  const rule = (selector: string, tokens: AxisPreset, indent = '') =>
    `${indent}${selector}${sp}{${nl}${Object.entries(tokens)
      .map(
        ([path, css]) =>
          `${options.minify ? '' : `${indent}  `}${cssVarName(path)}:${sp}${axisValueCss(css)};`,
      )
      .join(nl)}${nl}${indent}}`;
  const media = (query: string, body: string) => `@media ${query}${sp}{${nl}${body}${nl}}`;
  const indent = options.minify ? '' : '  ';
  const select = (attr: string, value: string, times = 3) => {
    const self = `[${attr}="${value}"]`;
    return `${self.repeat(times)},${sp}${self} [${THEME_ATTRIBUTE}]:not([${attr}])`;
  };
  const rules: string[] = [`:root{${AXES_SENTINEL}:1}`];
  for (const axis of AXIS_NAMES) {
    const attr = axisAttribute(axis);
    const def: AxisDefinition = AXES[axis];
    for (const [value, tokens] of Object.entries(def.presets)) {
      if (Object.keys(tokens).length > 0) rules.push(rule(select(attr, value), tokens));
    }
    if (def.system) {
      const tokens = def.presets[def.system.preset]!;
      rules.push(media(def.system.media, rule(select(attr, 'system'), tokens, indent)));
    }
  }
  // Glass without blur or translucency, for users who ask for less transparency or for forced
  // colours. (0,4,0) outweighs the axis presets; only the glass preset gets an opaque surface.
  const theme = `[${THEME_ATTRIBUTE}]`.repeat(4);
  const card = axisAttribute('card');
  const solid = [
    rule(`${theme},${sp}[${card}]${`[${card}]`.repeat(3)}`, { 'card.blur': '0px' }, indent),
    rule(select(card, 'glass', 4), { 'card.background': '{color.surface}' }, indent),
  ].join(nl);
  rules.push(media('(prefers-reduced-transparency: reduce)', solid));
  // Forced colours: the browser repaints colours; keep a visible, system-coloured focus ring.
  rules.push(
    media(
      '(forced-colors: active)',
      [
        solid,
        rule(
          `${theme},${sp}[${axisAttribute('focus')}]${`[${axisAttribute('focus')}]`.repeat(3)}`,
          {
            'color.focusRing': 'Highlight',
            'focus.width': '3px',
            'focus.offset': '2px',
          },
          indent,
        ),
      ].join(nl),
    ),
  );
  const header = options.minify
    ? ''
    : '/* ThemeGraft customization axes (ADRs 0021, 0022). Generated by @themegraft/core; do not edit. */\n';
  return header + rules.join(nl + nl) + nl;
}
