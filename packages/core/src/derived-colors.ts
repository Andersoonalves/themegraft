// Optional colour roles computed from the required ones (ADR 0021): a second action colour,
// info, soft status fills with readable text, surface and text levels, inverse surface. Pure and
// browser-safe, shared by `resolveTheme` and `themeFromColor`.
import { bestText, ensureContrast, isDark, mix, type Rgb } from './color.js';

const AA = 4.5;
const STATUSES = ['success', 'warning', 'danger', 'info'] as const;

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
];

/** Paths of `DERIVED_COLORS`. */
export const DERIVED_COLOR_PATHS: ReadonlySet<string> = new Set(DERIVED_COLORS.map((d) => d.path));

const readable = (fg: Rgb, ...bgs: Rgb[]): Rgb => {
  let c = fg;
  // Two rounds settle the case where moving for one background costs contrast on another.
  for (let round = 0; round < 2; round++) for (const bg of bgs) c = ensureContrast(c, bg, AA);
  return c;
};

/**
 * Fills in the `DERIVED_COLORS` that `colors` (token path → colour, one mode) lacks. Needs the
 * required colour roles; returns only what it added. A status fill is skipped when its status
 * colour is missing.
 */
export function deriveColors(colors: Readonly<Record<string, Rgb>>): Record<string, Rgb> {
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
    !infoWasSet && c('primaryForeground') ? c('primaryForeground') : bestText(c('info')!),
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
  return added;
}
