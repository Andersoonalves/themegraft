import { FONT_WEIGHT_NAMES, MODE_ATTRIBUTE, PREFIX, THEME_ATTRIBUTE } from './constants.js';
import type { ResolvedTheme, ThemeMode, TokenType } from './types.js';

export interface CompileOptions {
  /** Drop whitespace and the header comment. */
  minify?: boolean;
}

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
]);

const num = (n: number): string => String(Number(n.toFixed(4)));

/** `color.surfaceForeground` → `--tg-color-surface-foreground` (ADR 0002). */
export function cssVarName(path: string): string {
  const kebab = path
    .split('.')
    .map((s) =>
      s
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
        .toLowerCase(),
    )
    .join('-');
  return `--${PREFIX}-${kebab}`;
}

const family = (name: string): string =>
  GENERIC_FAMILIES.has(name) || /^[A-Za-z][A-Za-z0-9-]*$/.test(name)
    ? name
    : `"${name.replace(/"/g, '\\"')}"`;

const unitValue = (v: unknown): string =>
  typeof v === 'string'
    ? v
    : `${num((v as { value: number }).value)}${(v as { unit: string }).unit}`;

function color(v: unknown): string {
  if (typeof v === 'string') return v;
  const c = v as { components: [number, number, number]; alpha?: number; hex?: string };
  const alpha = c.alpha ?? 1;
  if (c.hex && alpha === 1) return c.hex;
  const rgb = c.components.map(num).join(' ');
  return alpha === 1 ? `color(srgb ${rgb})` : `color(srgb ${rgb} / ${num(alpha)})`;
}

/** Turns a resolved DTCG value of a supported `$type` into CSS text. */
export function serializeValue(type: TokenType, value: unknown): string {
  switch (type) {
    case 'color':
      return color(value);
    case 'dimension':
    case 'duration':
      return unitValue(value);
    case 'fontFamily':
      if (Array.isArray(value)) return value.map(String).map(family).join(', ');
      // A string with commas is taken as an already written CSS font stack.
      return String(value).includes(',') ? String(value) : family(String(value));
    case 'fontWeight':
      return typeof value === 'number'
        ? String(value)
        : String(FONT_WEIGHT_NAMES[value as keyof typeof FONT_WEIGHT_NAMES]);
    case 'cubicBezier':
      return `cubic-bezier(${(value as number[]).map(num).join(', ')})`;
    case 'number':
      return num(value as number);
    case 'shadow':
      return (Array.isArray(value) ? value : [value])
        .map((l: Record<string, unknown>) =>
          [
            l.inset ? 'inset' : '',
            unitValue(l.offsetX),
            unitValue(l.offsetY),
            unitValue(l.blur),
            unitValue(l.spread),
            color(l.color),
          ]
            .filter(Boolean)
            .join(' '),
        )
        .join(', ');
    case 'string':
      return String(value);
  }
}

// Token groups the compiler multiplies by a scale variable (ADR 0022), so the `text` and `motion`
// axes resize them without referencing the variable they set.
const SCALED: readonly [prefix: string, scale: string][] = [
  ['font.size.', 'font.scale'],
  ['motion.duration.', 'motion.scale'],
];

/** CSS variable name → CSS value for one mode (default: the theme's default mode). */
export function cssVariables(theme: ResolvedTheme, mode?: ThemeMode): Record<string, string> {
  const m = mode ?? theme.defaultMode;
  const out: Record<string, string> = {};
  for (const token of theme.tokens) {
    const name = cssVarName(token.path);
    if (name in out) {
      throw new Error(`Tokens map to the same CSS variable ${name}; rename one of them.`);
    }
    const css = serializeValue(token.type, token.values[m]);
    const scale = SCALED.find(([prefix]) => token.path.startsWith(prefix))?.[1];
    out[name] = scale ? `calc(${css} * var(${cssVarName(scale)}, 1))` : css;
  }
  return out;
}

/**
 * Compiles a resolved theme to static CSS (ADR 0011): one block with every variable for the
 * default mode, then one block per other mode with only the variables that differ.
 */
export function compileCss(theme: ResolvedTheme, options: CompileOptions = {}): string {
  const base = `[${THEME_ATTRIBUTE}="${theme.id}"]`;
  const blocks: { selector: string; mode: ThemeMode; vars: [string, string][] }[] = [];
  const baseVars = cssVariables(theme);
  blocks.push({ selector: base, mode: theme.defaultMode, vars: Object.entries(baseVars) });
  for (const mode of theme.modes) {
    if (mode === theme.defaultMode) continue;
    const vars = Object.entries(cssVariables(theme, mode)).filter(([k, v]) => baseVars[k] !== v);
    blocks.push({ selector: `${base}[${MODE_ATTRIBUTE}="${mode}"]`, mode, vars });
  }
  if (options.minify) {
    return blocks
      .map(
        (b) =>
          `${b.selector}{color-scheme:${b.mode};${b.vars.map(([k, v]) => `${k}:${v}`).join(';')}}`,
      )
      .join('');
  }
  const header = `/* ThemeGraft theme "${theme.id}" ${theme.meta.version}. Generated by @themegraft/core; do not edit. */\n`;
  return (
    header +
    blocks
      .map(
        (b) =>
          `${b.selector} {\n  color-scheme: ${b.mode};\n${b.vars.map(([k, v]) => `  ${k}: ${v};\n`).join('')}}\n`,
      )
      .join('\n')
  );
}
