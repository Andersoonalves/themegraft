// What the end-user picker offers on top of the raw axes (ADR 0026): ready-made style looks that
// set several axes at once, the accessibility switches, the text-size steps, curated brand
// swatches and the kind of mini preview each axis value is drawn with. Plain data: apps can build
// their own settings screens from it. Browser-safe, no DOM.
import { AXES, type AxisName, type AxisSelection, type AxisValue } from './axes.js';

/** A named combination of axes, shown as one card ("Compact", "Rounded"…). */
export interface StyleLook {
  readonly id: string;
  /** Axes it sets; every other axis any look sets is cleared when it is picked. */
  readonly axes: AxisSelection;
}

/**
 * Style looks, in display order. `theme` (no axes) is "what the theme designed". Picking a look
 * clears the other look axes, so looks never pile up.
 */
export const STYLE_LOOKS: readonly StyleLook[] = [
  { id: 'theme', axes: {} },
  {
    id: 'compact',
    axes: { density: 'compact', radius: 'subtle', shadow: 'none', table: 'headed' },
  },
  { id: 'comfortable', axes: { density: 'comfortable', radius: 'rounded', shadow: 'soft' } },
  {
    id: 'rounded',
    axes: { radius: 'round', button: 'pill', badge: 'pill', card: 'elevated', shadow: 'soft' },
  },
  {
    id: 'classic',
    axes: {
      radius: 'sharp',
      border: 'strong',
      shadow: 'none',
      card: 'bordered',
      button: 'square',
      table: 'striped',
    },
  },
  {
    id: 'editorial',
    axes: { font: 'editorial', radius: 'subtle', card: 'flat', button: 'caps', badge: 'caps' },
  },
];

/** Every axis some look sets (cleared when another look is picked). */
export const STYLE_LOOK_AXES: readonly AxisName[] = [
  ...new Set(STYLE_LOOKS.flatMap((look) => Object.keys(look.axes) as AxisName[])),
];

/** The look whose axes match `axes` exactly on the look axes, if any. */
export function activeLook(axes: AxisSelection): StyleLook | undefined {
  return STYLE_LOOKS.find((look) =>
    STYLE_LOOK_AXES.every((axis) => (look.axes[axis] ?? null) === (axes[axis] ?? null)),
  );
}

/** The axis selection that applies `look`: its axes, and `null` for the other look axes. */
export function lookSelection(look: StyleLook): { [A in AxisName]?: AxisValue<A> | null } {
  return Object.fromEntries(STYLE_LOOK_AXES.map((axis) => [axis, look.axes[axis] ?? null]));
}

/** An on/off accessibility setting: on picks `value`, off goes back to the theme. */
export interface AccessibilitySwitch {
  readonly axis: AxisName;
  readonly value: string;
}

/** Switches in display order (like the "Display & Text Size" screens of phones). */
export const ACCESSIBILITY_SWITCHES: readonly AccessibilitySwitch[] = [
  { axis: 'contrast', value: 'more' },
  { axis: 'motion', value: 'reduced' },
  { axis: 'font', value: 'legible' },
  { axis: 'spacing', value: 'relaxed' },
  { axis: 'focus', value: 'bold' },
];

/** Text size steps of the slider; `md` (scale 1) is the theme's own size, so it stores nothing. */
export const TEXT_SIZES = Object.keys(AXES.text.values) as AxisValue<'text'>[];
export const TEXT_SIZE_DEFAULT: AxisValue<'text'> = 'md';

/** Curated brand colours offered as one-tap swatches, before the free colour well. */
export const BRAND_SWATCHES: Readonly<Record<string, string>> = {
  violet: '#6d5efc',
  blue: '#2563eb',
  teal: '#0f766e',
  green: '#15803d',
  amber: '#b45309',
  red: '#dc2626',
  pink: '#db2777',
  graphite: '#334155',
};

/** How the picker draws a value of an axis in its mini preview. */
export type AxisSample =
  | 'density'
  | 'corner'
  | 'text'
  | 'type'
  | 'spacing'
  | 'shadow'
  | 'border'
  | 'focus'
  | 'motion'
  | 'button'
  | 'field'
  | 'card'
  | 'nav'
  | 'badge'
  | 'table'
  | 'palette'
  | 'contrast';

/**
 * Mini preview per axis. Each preview is drawn with the axis value set on it, so it shows the real
 * preset. An axis left out (a new one) gets a plain text tile.
 */
export const AXIS_SAMPLES: Partial<Record<AxisName, AxisSample>> = {
  density: 'density',
  radius: 'corner',
  text: 'text',
  font: 'type',
  spacing: 'spacing',
  shadow: 'shadow',
  border: 'border',
  focus: 'focus',
  motion: 'motion',
  button: 'button',
  input: 'field',
  card: 'card',
  nav: 'nav',
  badge: 'badge',
  table: 'table',
  vision: 'palette',
  contrast: 'contrast',
};
