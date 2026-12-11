// Optional colour roles computed from the required ones (ADR 0021): a second action colour,
// info, soft status fills with readable text, surface and text levels, inverse surface; chart
// colours and colour-vision-deficiency (CVD) variants of the status colours (ADR 0024). Pure and
// browser-safe, shared by `resolveTheme` and `themeFromColor`.
import {
  bestText,
  deltaE,
  ensureContrast,
  fromOklch,
  isDark,
  mix,
  simulateCvd,
  solidPair,
  toOklch,
  type CvdKind,
  type Rgb,
} from './color.js';

const AA = 4.5;
// WCAG 1.4.11 non-text contrast.
const NON_TEXT = 3;
const STATUSES = ['success', 'warning', 'danger', 'info'] as const;

/** Number of categorical chart colours (`color.chart.1` … `color.chart.8`). */
export const CHART_SIZE = 8;
/** Contrast every computed chart colour keeps against `color.surface` (WCAG non-text, 3:1). */
export const CHART_MIN_CONTRAST = 3;
// Golden-angle hue steps from the brand hue: neighbours land far apart on the wheel.
const CHART_HUES = Array.from({ length: CHART_SIZE }, (_, i) => (i * 137.5) % 360);

/**
 * Colour-vision variants (ADR 0024, GitHub model): the status colours re-hued so a person with
 * that deficiency tells them apart (red/green → orange/blue), and the chart colours reordered so
 * neighbours stay distinct for them. The `vision` axis swaps them in.
 */
export const VISION_VARIANTS = {
  protanDeutan: { kinds: ['protan', 'deutan'], hues: { success: 250, danger: 50, warning: 90 } },
  tritan: { kinds: ['tritan'], hues: { success: 200, danger: 20, warning: 70 } },
} as const satisfies Record<
  string,
  { kinds: readonly CvdKind[]; hues: Record<'success' | 'danger' | 'warning', number> }
>;
export type VisionVariant = keyof typeof VISION_VARIANTS;
const VISION_STATUSES = ['success', 'danger', 'warning'] as const;
/** Perceptual distance (OKLab ΔE × 100) the vision variants aim for between status fills. */
export const VISION_MIN_DISTANCE = 15;
/** Roles each vision variant sets, under `color.<variant>.`. */
export const VISION_ROLES = [
  ...VISION_STATUSES.flatMap((s) => [s, `${s}Foreground`, `${s}Subtle`, `${s}SubtleForeground`]),
  ...Array.from({ length: CHART_SIZE }, (_, i) => `chart.${i + 1}`),
] as const;

/**
 * Colour tokens a contract-complete theme gets when it leaves them out, in the order they are
 * computed (later rules may read earlier results). `rule` documents the fallback.
 */
export const DERIVED_COLORS: readonly { path: string; rule: string }[] = [
  { path: 'color.info', rule: '{color.primary}' },
  { path: 'color.infoForeground', rule: '{color.primaryForeground}, or the best of black/white' },
  { path: 'color.secondaryFill', rule: '{color.muted}' },
  {
    path: 'color.secondaryFillForeground',
    rule: '{color.foreground}, moved to AA on secondaryFill',
  },
  ...STATUSES.flatMap((s) => [
    {
      path: `color.${s}Subtle`,
      rule: `{color.${s}} mixed into {color.surface} (12% light, 20% dark); needs {color.${s}}`,
    },
    {
      path: `color.${s}SubtleForeground`,
      rule: `{color.${s}}, moved to AA on ${s}Subtle`,
    },
  ]),
  { path: 'color.surface2', rule: '{color.surface} 3.5% (dark 6%) toward {color.foreground}' },
  { path: 'color.surface3', rule: '{color.surface} 7% (dark 12%) toward {color.foreground}' },
  {
    path: 'color.text2',
    rule: '{color.foreground} 30% toward {color.background}, AA on background, surface, surface2',
  },
  {
    path: 'color.text3',
    rule: '{color.mutedForeground}, AA on background, surface and surface2',
  },
  { path: 'color.inverseSurface', rule: '{color.foreground}' },
  { path: 'color.inverseForeground', rule: '{color.background}' },
  ...Array.from({ length: CHART_SIZE }, (_, i) => ({
    path: `color.chart.${i + 1}`,
    rule: `categorical: {color.primary} hue + ${CHART_HUES[i]}°, alternating lightness, at least ${CHART_MIN_CONTRAST}:1 on {color.surface}`,
  })),
  ...Object.entries(VISION_VARIANTS).flatMap(([variant, v]) =>
    VISION_ROLES.map((role) => ({
      path: `color.${variant}.${role}`,
      rule: role.startsWith('chart.')
        ? `the chart colours reordered for ${v.kinds.join('/')} vision`
        : `{color.${role}} for ${v.kinds.join('/')} vision${
            role in v.hues ? ` (hue ${v.hues[role as 'success']}°, AA with its foreground)` : ''
          }`,
    })),
  ),
  // Text selection and scrollbars (ADR 0022)
  {
    path: 'color.selection',
    rule: '{color.primary} mixed into {color.background} (22% light, 35% dark)',
  },
  { path: 'color.selectionForeground', rule: '{color.foreground}, moved to AA on selection' },
  { path: 'color.scrollbarTrack', rule: '{color.background}' },
  {
    path: 'color.scrollbarThumb',
    rule: '{color.background} 25% (dark 30%) toward {color.foreground}, 3:1 on the track',
  },
];

/** Paths of `DERIVED_COLORS`. */
export const DERIVED_COLOR_PATHS: ReadonlySet<string> = new Set(DERIVED_COLORS.map((d) => d.path));

/** `fg` moved until it reads at `min` (default AA) on every one of `bgs`. */
export const readableOnAll = (fg: Rgb, bgs: readonly Rgb[], min = AA): Rgb => {
  let c = fg;
  // Two rounds settle the case where moving for one background costs contrast on another.
  for (let round = 0; round < 2; round++) for (const bg of bgs) c = ensureContrast(c, bg, min);
  return c;
};

/** The computed chart palette for one mode. */
export function chartColors(primary: Rgb, surface: Rgb): Rgb[] {
  const { h } = toOklch(primary);
  const dark = isDark(surface);
  return CHART_HUES.map((offset, i) => {
    const l = dark ? (i % 2 ? 0.82 : 0.68) : i % 2 ? 0.68 : 0.52;
    const c = fromOklch({ l, c: 0.15, h: (h + offset) % 360 });
    return ensureContrast(c, surface, CHART_MIN_CONTRAST);
  });
}

/** Smallest perceptual distance seen by any of `kinds` (normal vision when empty). */
export function cvdDistance(a: Rgb, b: Rgb, kinds: readonly CvdKind[] = []): number {
  if (kinds.length === 0) return deltaE(a, b);
  return Math.min(...kinds.map((k) => deltaE(simulateCvd(a, k), simulateCvd(b, k))));
}

/**
 * Order of `colors` (first one kept first) that maximizes the smallest distance between
 * neighbours as seen by `kinds`. Exhaustive with pruning: fine for the 8 chart colours.
 */
export function distinctOrder(colors: readonly Rgb[], kinds: readonly CvdKind[]): number[] {
  const seen = kinds.length ? kinds.map((k) => colors.map((c) => simulateCvd(c, k))) : [colors];
  const d = colors.map((_, i) =>
    colors.map((_, j) => Math.min(...seen.map((s) => deltaE(s[i]!, s[j]!)))),
  );
  let best = colors.map((_, i) => i);
  let bestMin = -1;
  const walk = (order: number[], min: number) => {
    if (min <= bestMin) return;
    if (order.length === colors.length) {
      best = order;
      bestMin = min;
      return;
    }
    for (let i = 0; i < colors.length; i++) {
      if (!order.includes(i)) walk([...order, i], Math.min(min, d[order.at(-1)!]![i]!));
    }
  };
  if (colors.length > 0) walk([0], Infinity);
  return best;
}

/**
 * Fills in the `DERIVED_COLORS` that `colors` (token path → colour, one mode) lacks. Needs the
 * required colour roles; returns only what it added. A status fill is skipped when its status
 * colour is missing.
 */
export function deriveColors(
  colors: Readonly<Record<string, Rgb>>,
  /** Contrast every computed text colour reaches; `themeFromColor` raises it for `contrast`. */
  min = AA,
): Record<string, Rgb> {
  const readable = (fg: Rgb, ...bgs: Rgb[]) => readableOnAll(fg, bgs, min);
  const all: Record<string, Rgb> = { ...colors };
  const added: Record<string, Rgb> = {};
  const set = (path: string, make: () => Rgb | undefined) => {
    if (all[path]) return;
    const value = make();
    if (value) all[path] = added[path] = value;
  };
  const c = (role: string) => all[`color.${role}`];
  const surface = c('surface');
  const foreground = c('foreground');
  const background = c('background');
  if (!surface || !foreground || !background) return added;
  const dark = isDark(surface);

  const infoWasSet = Boolean(c('info'));
  set('color.info', () => c('primary'));
  set('color.infoForeground', () =>
    !infoWasSet && c('primaryForeground')
      ? c('primaryForeground')
      : readable(bestText(c('info')!), c('info')!),
  );
  set('color.secondaryFill', () => c('muted'));
  set('color.secondaryFillForeground', () =>
    c('secondaryFill') ? readable(foreground, c('secondaryFill')!) : undefined,
  );
  for (const s of STATUSES) {
    const base = c(s);
    if (!base) continue;
    set(`color.${s}Subtle`, () => mix(surface, base, dark ? 0.2 : 0.12));
    set(`color.${s}SubtleForeground`, () => readable(base, c(`${s}Subtle`)!));
  }
  set('color.surface2', () => mix(surface, foreground, dark ? 0.06 : 0.035));
  set('color.surface3', () => mix(surface, foreground, dark ? 0.12 : 0.07));
  set('color.text2', () =>
    readable(mix(foreground, background, 0.3), background, surface, c('surface2')!),
  );
  set('color.text3', () =>
    c('mutedForeground')
      ? readable(c('mutedForeground')!, background, surface, c('surface2')!)
      : undefined,
  );
  set('color.inverseSurface', () => foreground);
  set('color.inverseForeground', () => background);

  const primary = c('primary');
  const palette = primary ? chartColors(primary, surface) : [];
  palette.forEach((color, i) => set(`color.chart.${i + 1}`, () => color));

  for (const [variant, v] of Object.entries(VISION_VARIANTS)) {
    const at = (role: string) => `color.${variant}.${role}`;
    const seen: Rgb[] = [];
    for (const s of VISION_STATUSES) {
      const base = c(s);
      if (!base) continue;
      const { l, c: chroma } = toOklch(base);
      const make = (light: number) =>
        solidPair(fromOklch({ l: light, c: Math.max(chroma, 0.13), h: v.hues[s] }), min);
      let [fill, text] = make(l);
      // Hue alone may not separate two statuses for this vision (orange and yellow both read as
      // yellow to protans): step lightness, lighter and darker in turn, until they part.
      for (let step = 1; step <= 30; step++) {
        if (seen.every((o) => cvdDistance(o, fill, v.kinds) >= VISION_MIN_DISTANCE)) break;
        const next = l + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.025;
        if (next > 0.05 && next < 0.97) [fill, text] = make(next);
      }
      set(at(s), () => fill);
      set(at(`${s}Foreground`), () => text);
      set(at(`${s}Subtle`), () => mix(surface, c(`${variant}.${s}`)!, dark ? 0.2 : 0.12));
      set(at(`${s}SubtleForeground`), () =>
        readable(c(`${variant}.${s}`)!, c(`${variant}.${s}Subtle`)!),
      );
      seen.push(c(`${variant}.${s}`)!);
    }
    const chart = Array.from({ length: CHART_SIZE }, (_, i) => c(`chart.${i + 1}`));
    if (chart.every(Boolean)) {
      distinctOrder(chart as Rgb[], v.kinds).forEach((from, i) =>
        set(`color.${variant}.chart.${i + 1}`, () => chart[from]),
      );
    }
  }

  if (primary) set('color.selection', () => mix(background, primary, dark ? 0.35 : 0.22));
  set('color.selectionForeground', () =>
    c('selection') ? readable(foreground, c('selection')!) : undefined,
  );
  set('color.scrollbarTrack', () => background);
  set('color.scrollbarThumb', () =>
    ensureContrast(mix(background, foreground, dark ? 0.3 : 0.25), c('scrollbarTrack')!, NON_TEXT),
  );
  return added;
}
