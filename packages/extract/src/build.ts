// Turns observations into a complete, valid theme: fills gaps from a base theme, derives the
// missing mode, fixes contract contrast pairs and records where every value came from.
import {
  CONTRAST_PAIRS,
  resolveTheme,
  validateTheme,
  type ThemeDocument,
  type ThemeMode,
} from '@themegraft/core';
import minimal from '../../../themes/minimal.json' with { type: 'json' };
import {
  BLACK,
  contrastRatio,
  isDark,
  mix,
  parseColor,
  readableOn,
  toHex,
  toOklch,
  withLightness,
  type Rgb,
} from './color.js';
import {
  COLOR_ROLES,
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

type Palette = Record<ColorRole, Finding<Rgb>>;

const MODES: ThemeMode[] = ['light', 'dark'];
const SPACE_STEPS = [1, 2, 3, 4, 6, 8, 12, 16];
/** Optional tokens copied when the base theme has them, so apps that read them (the playground's
 * accent, status colours, larger sizes) do not fall back to another theme's values. */
const OPTIONAL_TOKENS = [
  'color.accent',
  'color.success',
  'color.successForeground',
  'color.warning',
  'color.warningForeground',
  'font.size.xl',
  'font.weight.medium',
  'font.tracking.heading',
  'shadow.lg',
];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d = 2) => Number(v.toFixed(d));
const px = (v: number) => `${round(v)}px`;
const rem = (v: number) => `${round(v / 16, 4)}rem`;

/** The official theme used for everything a source does not show. */
export const DEFAULT_BASE = minimal as unknown as ThemeDocument;

/** `"My Brand"` → `my-brand` (a valid theme id). */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'extracted';
}

/**
 * Keeps only font names that are safe inside CSS and theme files (letters, digits, space, `_ . -`),
 * without quotes. A stack with no safe name gives `undefined`.
 */
export function cleanFontStack(raw: string | string[]): string[] | undefined {
  const names = (Array.isArray(raw) ? raw : raw.split(','))
    .map((n) =>
      n
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim(),
    )
    .filter((n) => n.length > 0 && n.length <= 64 && /^[\p{L}\p{N} _.-]+$/u.test(n));
  return names.length ? [...new Set(names)].slice(0, 6) : undefined;
}

function baseReader(base: ThemeDocument) {
  const resolved = resolveTheme(base);
  const byPath = new Map(resolved.tokens.map((t) => [t.path, t]));
  const value = (path: string, mode: ThemeMode): unknown => {
    const t = byPath.get(path);
    if (!t) throw new Error(`Base theme has no token "${path}".`);
    return t.values[mode] ?? t.values[resolved.defaultMode];
  };
  const color = (path: string, mode: ThemeMode): Rgb => {
    const v = value(path, mode);
    if (typeof v === 'string') return parseColor(v) ?? BLACK;
    const c = v as { components: number[]; alpha?: number };
    const [r, g, b] = c.components.map((x) => Math.round(x * 255));
    return { r: r!, g: g!, b: b!, a: c.alpha ?? 1 };
  };
  return { value, color, id: resolved.id, type: (path: string) => byPath.get(path)?.type };
}

type Base = ReturnType<typeof baseReader>;

/** Fills the roles a measured mode did not show, from the roles it did. */
function completeMode(found: Partial<Palette>, mode: ThemeMode, base: Base): Palette {
  const fromBase = (role: ColorRole): Finding<Rgb> => ({
    value: base.color(`color.${role}`, mode),
    source: `base theme "${base.id}"`,
    confidence: 0,
  });
  const derived = (value: Rgb, how: string): Finding<Rgb> => ({
    value,
    source: `derived: ${how}`,
    confidence: 0.3,
  });
  const bg = found.background ?? fromBase('background');
  const fg = found.foreground ?? derived(readableOn(bg.value), 'readable text on background');
  const primary = found.primary ?? fromBase('primary');
  const danger = found.danger ?? fromBase('danger');
  const surface = found.surface ?? derived(mix(bg.value, fg.value, 0.03), 'background toward text');
  const muted = found.muted ?? derived(mix(bg.value, fg.value, 0.05), 'background toward text');
  return {
    background: bg,
    foreground: fg,
    surface,
    surfaceForeground: found.surfaceForeground ?? {
      ...fg,
      source: `same as foreground (${fg.source})`,
    },
    muted,
    mutedForeground:
      found.mutedForeground ?? derived(mix(fg.value, bg.value, 0.4), 'text toward background'),
    border: found.border ?? derived(mix(bg.value, fg.value, 0.14), 'background toward text'),
    primary,
    primaryForeground:
      found.primaryForeground ?? derived(readableOn(primary.value), 'readable text on primary'),
    danger,
    dangerForeground:
      found.dangerForeground ??
      (found.danger
        ? derived(readableOn(danger.value), 'readable text on danger')
        : fromBase('dangerForeground')),
    focusRing: found.focusRing ?? { ...primary, source: `same as primary (${primary.source})` },
  };
}

/** Builds the other mode from a measured one, keeping hues and moving lightness. */
function deriveMode(from: Palette, fromMode: ThemeMode, to: ThemeMode): Palette {
  const toDark = to === 'dark';
  const L: Record<ColorRole, number> = toDark
    ? ({
        background: 0.18,
        surface: 0.22,
        muted: 0.27,
        border: 0.35,
        foreground: 0.95,
        surfaceForeground: 0.95,
        mutedForeground: 0.72,
      } as Record<ColorRole, number>)
    : ({
        background: 0.995,
        surface: 0.975,
        muted: 0.945,
        border: 0.89,
        foreground: 0.22,
        surfaceForeground: 0.22,
        mutedForeground: 0.5,
      } as Record<ColorRole, number>);
  const accent = (c: Rgb) => {
    const l = toOklch(c).l;
    if (toDark) return l < 0.65 ? withLightness(c, clamp(l + 0.15, 0.65, 0.8)) : c;
    return l > 0.6 ? withLightness(c, clamp(l - 0.15, 0.45, 0.6)) : c;
  };
  const out = {} as Palette;
  const note = (role: ColorRole, value: Rgb, how: string): Finding<Rgb> => ({
    value,
    source: `derived for ${to} from ${fromMode} ${role}${how}`,
    confidence: round(from[role].confidence * 0.5),
  });
  for (const role of [
    'background',
    'surface',
    'muted',
    'border',
    'foreground',
    'surfaceForeground',
    'mutedForeground',
  ] as const) {
    out[role] = note(
      role,
      withLightness(from[role].value, L[role], role.endsWith('oreground') ? 0.03 : 0.02),
      '',
    );
  }
  out.primary = note('primary', accent(from.primary.value), '');
  out.danger = note('danger', accent(from.danger.value), '');
  out.primaryForeground = note(
    'primaryForeground',
    readableOn(out.primary.value),
    ' (readable on primary)',
  );
  out.dangerForeground = note(
    'dangerForeground',
    readableOn(out.danger.value),
    ' (readable on danger)',
  );
  out.focusRing = note('focusRing', accent(from.focusRing.value), '');
  return out;
}

/** Moves `fg` in lightness until it reaches `min` contrast on `bg`. */
export function pushContrast(fg: Rgb, bg: Rgb, min: number): Rgb {
  const target = min + 0.02;
  if (contrastRatio(fg, bg) >= target) return fg;
  const { l } = toOklch(fg);
  for (const dir of isDark(bg) ? [1, -1] : [-1, 1]) {
    for (let next = l + dir * 0.01; next >= 0 && next <= 1; next += dir * 0.01) {
      const c = withLightness(fg, next);
      if (contrastRatio(c, bg) >= target) return c;
    }
  }
  return readableOn(bg);
}

/**
 * Makes every contract pair (`CONTRAST_PAIRS`) meet its minimum by moving the foreground side,
 * so brand backgrounds stay as measured. Mutates `palette`; returns what changed.
 */
export function fixContrast(
  palette: Record<ColorRole, Rgb>,
  mode: ThemeMode,
): ContrastAdjustment[] {
  const changes: ContrastAdjustment[] = [];
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const pair of CONTRAST_PAIRS) {
      const fgRole = pair.foreground.slice(6) as ColorRole;
      const bgRole = pair.background.slice(6) as ColorRole;
      const before = contrastRatio(palette[fgRole], palette[bgRole]);
      if (before >= pair.min) continue;
      const next = pushContrast(palette[fgRole], palette[bgRole], pair.min);
      changes.push({
        mode,
        token: pair.foreground,
        against: pair.background,
        from: toHex(palette[fgRole]),
        to: toHex(next),
        ratioBefore: round(before),
        ratioAfter: round(contrastRatio(next, palette[bgRole])),
        min: pair.min,
      });
      palette[fgRole] = next;
      changed = true;
    }
    if (!changed) break;
  }
  return changes;
}

const shadowValue = (s: ShadowLayer) => ({
  color: toHex(s.color),
  offsetX: px(s.offsetX),
  offsetY: px(s.offsetY),
  blur: px(Math.max(0, s.blur)),
  spread: px(s.spread),
});

/** Same geometry; alpha raised for dark backgrounds or lowered for light ones. */
const shadowFor = (s: ShadowLayer, measured: ThemeMode, mode: ThemeMode): ShadowLayer => {
  if (measured === mode) return s;
  const a = s.color.a ?? 1;
  return {
    ...s,
    color: { ...BLACK, a: mode === 'dark' ? clamp(a * 4, 0.3, 0.6) : clamp(a / 4, 0.05, 0.2) },
  };
};

export interface SourceInfo {
  kind: 'url' | 'image';
  ref: string;
  notes?: string[];
  description?: string;
}

/**
 * Assembles a contract-complete DTCG theme from observations. The result always validates with
 * `@themegraft/core` (`strict`); an internal error is thrown otherwise.
 */
export function buildTheme(
  obs: Observations,
  source: SourceInfo,
  options: BuildOptions = {},
): { theme: ThemeDocument; report: Omit<ExtractReport, 'ai'> } {
  const base = baseReader(options.base ?? DEFAULT_BASE);
  const tokens: TokenReport[] = [];
  const notes = [...(source.notes ?? [])];

  // Colours.
  const measured = MODES.filter((m) => Object.keys(obs.colors[m] ?? {}).length > 0);
  const palettes = {} as Record<ThemeMode, Palette>;
  for (const m of measured) palettes[m] = completeMode(obs.colors[m]!, m, base);
  if (measured.length === 0) {
    for (const m of MODES) palettes[m] = completeMode({}, m, base);
    notes.push('No colour could be measured; colours come from the base theme.');
  }
  for (const m of MODES) {
    if (palettes[m]) continue;
    const from = measured[0]!;
    palettes[m] = deriveMode(palettes[from], from, m);
  }
  const contrastAdjustments: ContrastAdjustment[] = [];
  const finalColors = {} as Record<ThemeMode, Record<ColorRole, Rgb>>;
  for (const m of MODES) {
    const flat = Object.fromEntries(COLOR_ROLES.map((r) => [r, palettes[m][r].value])) as Record<
      ColorRole,
      Rgb
    >;
    contrastAdjustments.push(...fixContrast(flat, m));
    finalColors[m] = flat;
    for (const r of COLOR_ROLES) {
      const f = palettes[m][r];
      const adjusted = contrastAdjustments.some((a) => a.mode === m && a.token === `color.${r}`);
      tokens.push({
        path: `color.${r}`,
        mode: m,
        value: toHex(flat[r]),
        source: adjusted ? `${f.source}; adjusted for contrast` : f.source,
        confidence: f.confidence,
      });
    }
  }

  // Everything else: observation, or the base theme's value per mode.
  const measuredMode = obs.defaultMode ?? measured[0] ?? 'light';
  const single = <T>(path: string, f: Finding<T> | undefined, format: (v: T) => unknown) => {
    const values = Object.fromEntries(
      MODES.map((m) => [m, f ? format(f.value) : base.value(path, m)]),
    ) as Record<ThemeMode, unknown>;
    tokens.push({
      path,
      value: values[measuredMode],
      source: f ? f.source : `base theme "${base.id}"`,
      confidence: f ? f.confidence : 0,
    });
    return values;
  };
  const fam = (k: 'body' | 'heading' | 'mono') =>
    single(`font.family.${k}`, obs.fontFamily?.[k], (v) => v);
  const size = (k: 'sm' | 'md' | 'lg') => single(`font.size.${k}`, obs.fontSize?.[k], rem);
  const weight = (k: 'regular' | 'bold') =>
    single(`font.weight.${k}`, obs.fontWeight?.[k], (v) => clamp(Math.round(v), 1, 1000));
  const radius = (k: 'sm' | 'md' | 'lg') => single(`radius.${k}`, obs.radius?.[k], px);
  const shadow = (k: 'sm' | 'md') => {
    const f = obs.shadow?.[k];
    const values = Object.fromEntries(
      MODES.map((m) => [
        m,
        f ? shadowValue(shadowFor(f.value, measuredMode, m)) : base.value(`shadow.${k}`, m),
      ]),
    ) as Record<ThemeMode, unknown>;
    tokens.push({
      path: `shadow.${k}`,
      value: values[measuredMode],
      source: f ? f.source : `base theme "${base.id}"`,
      confidence: f ? f.confidence : 0,
    });
    return values;
  };
  const space = SPACE_STEPS.map((step, i) =>
    single(
      `space.${i + 1}`,
      obs.spaceUnit && { ...obs.spaceUnit, value: obs.spaceUnit.value * step },
      px,
    ),
  );

  const token = (values: Record<ThemeMode, unknown>) => {
    const same = JSON.stringify(values.light) === JSON.stringify(values.dark);
    return same
      ? { $value: values.light }
      : {
          $value: values.light,
          $extensions: { 'dev.themegraft': { mode: { dark: values.dark } } },
        };
  };
  const colorToken = (r: ColorRole) =>
    token({ light: toHex(finalColors.light[r]), dark: toHex(finalColors.dark[r]) });

  const name = (options.name ?? 'Extracted').trim() || 'Extracted';
  const theme: ThemeDocument = {
    $schema: 'https://themegraft.dev/schema/theme-0.1.json',
    ...(source.description ? { $description: source.description } : {}),
    $extensions: {
      'dev.themegraft': {
        contract: '0.1',
        id: options.id ?? slugify(name),
        name,
        version: '0.1.0',
        tags: ['extracted'],
        modes: ['light', 'dark'],
        defaultMode: measuredMode,
      },
    },
    color: { $type: 'color', ...Object.fromEntries(COLOR_ROLES.map((r) => [r, colorToken(r)])) },
    font: {
      family: {
        $type: 'fontFamily',
        body: token(fam('body')),
        heading: token(fam('heading')),
        mono: token(fam('mono')),
      },
      size: {
        $type: 'dimension',
        sm: token(size('sm')),
        md: token(size('md')),
        lg: token(size('lg')),
      },
      weight: {
        $type: 'fontWeight',
        regular: token(weight('regular')),
        bold: token(weight('bold')),
      },
      lineHeight: {
        $type: 'number',
        body: token(single('font.lineHeight.body', obs.lineHeight, (v) => round(v))),
      },
    },
    radius: {
      $type: 'dimension',
      sm: token(radius('sm')),
      md: token(radius('md')),
      lg: token(radius('lg')),
    },
    space: {
      $type: 'dimension',
      ...Object.fromEntries(space.map((v, i) => [String(i + 1), token(v)])),
    },
    shadow: { $type: 'shadow', sm: token(shadow('sm')), md: token(shadow('md')) },
    motion: {
      duration: {
        $type: 'duration',
        fast: token(single('motion.duration.fast', undefined, String)),
        base: token(single('motion.duration.base', undefined, String)),
      },
      easing: {
        $type: 'cubicBezier',
        standard: token(single('motion.easing.standard', undefined, String)),
      },
    },
  };

  for (const path of OPTIONAL_TOKENS) {
    const type = base.type(path);
    if (!type) continue;
    // The accent follows the extracted primary; the rest keeps the base theme's values.
    const accent = path === 'color.accent';
    const values = Object.fromEntries(
      MODES.map((m) => [m, accent ? toHex(finalColors[m].primary) : base.value(path, m)]),
    ) as Record<ThemeMode, unknown>;
    tokens.push({
      path,
      value: values[measuredMode],
      source: accent ? 'same as primary' : `base theme "${base.id}" (optional token)`,
      confidence: accent ? 0.3 : 0,
    });
    const segments = path.split('.');
    let group = theme as Record<string, unknown>;
    for (const seg of segments.slice(0, -1)) group = (group[seg] ??= {}) as Record<string, unknown>;
    group[segments.at(-1)!] = { $type: type, ...token(values) };
  }

  const result = validateTheme(theme, { strict: true });
  if (!result.ok) {
    const issues = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new Error(`Internal error: the extracted theme does not validate (${issues}).`);
  }
  return {
    theme,
    report: {
      source: { kind: source.kind, ref: source.ref },
      measuredModes: measured,
      tokens,
      contrastAdjustments,
      warnings: result.warnings,
      notes,
    },
  };
}

/** Plain-text summary of an extraction, one line per item (CLI, MCP and playground use it). */
export function summarizeExtraction(result: ExtractResult): string[] {
  const { theme, report } = result;
  const meta = theme.$extensions['dev.themegraft'];
  const mode = meta.defaultMode ?? 'light';
  const key = [
    'color.background',
    'color.foreground',
    'color.surface',
    'color.primary',
    'color.danger',
  ];
  const colors = report.tokens
    .filter((t) => t.mode === mode && key.includes(t.path))
    .map((t) => `${t.path.slice(6)} ${String(t.value)}`)
    .join(', ');
  const weak = report.tokens.filter((t) => t.confidence < 0.5).length;
  return [
    `Theme "${meta.name}" (${meta.id}), default mode ${mode}; measured: ${report.measuredModes.join(', ') || 'none'}; ${report.tokens.length} values.`,
    `Key colours (${mode}): ${colors}.`,
    `Contrast fixes: ${report.contrastAdjustments.length}${report.contrastAdjustments
      .map(
        (a) =>
          `\n  ${a.mode} ${a.token} ${a.from} -> ${a.to} (${a.ratioBefore} -> ${a.ratioAfter}, min ${a.min} on ${a.against})`,
      )
      .join('')}`,
    `Low confidence (base theme or derived): ${weak} of ${report.tokens.length} values.`,
    `AI: ${report.ai.note}`,
    ...report.notes.map((n) => `Note: ${n}`),
  ];
}
