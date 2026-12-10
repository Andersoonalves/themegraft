// Authoring helpers: build or patch a theme from a flat token map, repair contract contrast,
// flatten a composed theme into a standalone file and diff two themes. Deterministic; this is the
// rail an assistant (MCP, CLI) uses so whatever it writes stays a valid, accessible theme.
import { DERIVED_TOKENS, EXTENSION_KEY, REQUIRED_TOKENS, THEME_MODES } from './constants.js';
import {
  checkContrast,
  fixContrastPairs,
  pairColors,
  type ContrastCheck,
  type ContrastFix,
} from './contrast.js';
import { analyzeTheme, ThemeGraftError, type ResolveOptions } from './resolve.js';
import { ALIAS_PATTERN } from './schema.js';
import type {
  ResolvedTheme,
  ThemeDocument,
  ThemeIssue,
  ThemeMeta,
  ThemeMode,
  TokenType,
} from './types.js';

/**
 * Changes to a theme, keyed by token path (`color.primary`). A value may be:
 * - a literal or an alias (`"#2563eb"`, `"{color.brand.600}"`): the token's value in every mode;
 * - `{ "light"?: v, "dark"?: v }`: values for those modes only (others keep theirs);
 * - a DTCG token object with `$value` (and `$type`, `$description`, `$extensions`): replaces it;
 * - `null`: removes a token the theme itself defines.
 */
export type TokenPatch = Record<string, unknown>;

/** Input of `createTheme`. Unset metadata gets defaults: version 1.0.0, modes light and dark. */
export interface NewTheme {
  id: string;
  name: string;
  description?: string;
  version?: string;
  author?: string;
  license?: string;
  tags?: string[];
  modes?: ThemeMode[];
  defaultMode?: ThemeMode;
  /** Official (or given) themes to build on, lowest precedence first. */
  extends?: string[];
  tokens?: TokenPatch;
}

/** Output of `authorTheme`: the (possibly repaired) theme and everything known about it. */
export interface AuthorResult {
  theme: ThemeDocument;
  /** No validation error: the theme compiles. */
  ok: boolean;
  /** Every required token present (contract level 1). */
  complete: boolean;
  /** Every contract pair meets WCAG 2.2 AA in every mode (level 2). */
  accessible: boolean;
  errors: ThemeIssue[];
  warnings: ThemeIssue[];
  contrast: ContrastCheck[];
  fixes: ContrastFix[];
  resolved?: ResolvedTheme;
}

export interface ThemeDiff {
  /** Token paths only in the second theme. */
  added: string[];
  /** Token paths only in the first theme. */
  removed: string[];
  /** Tokens in both whose type or value in a mode differs. */
  changed: { path: string; mode?: ThemeMode; from: unknown; to: unknown }[];
  unchanged: number;
}

type Node = Record<string, unknown>;

const isRecord = (v: unknown): v is Node =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const fail = (path: string, message: string): never => {
  throw new ThemeGraftError([{ code: 'INVALID_VALUE', path, message }]);
};
const isPerMode = (v: unknown): v is Partial<Record<ThemeMode, unknown>> =>
  isRecord(v) &&
  Object.keys(v).length > 0 &&
  Object.keys(v).every((k) => (THEME_MODES as readonly string[]).includes(k));

function metaOf(doc: Node): Partial<ThemeMeta> {
  const ext = isRecord(doc.$extensions) ? doc.$extensions[EXTENSION_KEY] : undefined;
  return isRecord(ext) ? (ext as Partial<ThemeMeta>) : {};
}

function modesOf(doc: Node): { modes: ThemeMode[]; defaultMode: ThemeMode } {
  const meta = metaOf(doc);
  const modes = Array.isArray(meta.modes) && meta.modes.length ? meta.modes : [...THEME_MODES];
  return {
    modes,
    defaultMode: meta.defaultMode ?? (modes.includes('light') ? 'light' : modes[0]!),
  };
}

/** `$type` for a new token from its value (and path, for font families and weights). */
const CONTRACT_TYPES = new Map(DERIVED_TOKENS.map((d) => [d.path, d.type]));

function inferType(path: string, value: unknown): TokenType | undefined {
  const under = (group: string) => path.startsWith(`${group}.`);
  if (typeof value === 'string' && ALIAS_PATTERN.test(value)) return undefined;
  // A personality token (ADR 0020) has one type: `button.fontWeight: 700` is a fontWeight.
  const known = CONTRACT_TYPES.get(path);
  if (known) return known;
  if (typeof value === 'string') {
    if (/^#[0-9a-f]{3,8}$/i.test(value)) return 'color';
    if (/^-?(?:\d+|\d*\.\d+)(?:px|rem)$/.test(value)) return 'dimension';
    if (/^(?:\d+|\d*\.\d+)(?:ms|s)$/.test(value)) return 'duration';
    if (under('font.weight')) return 'fontWeight';
    return under('font.family') ? 'fontFamily' : 'string';
  }
  if (typeof value === 'number') return under('font.weight') ? 'fontWeight' : 'number';
  if (Array.isArray(value)) {
    if (value.length === 4 && value.every((v) => typeof v === 'number')) return 'cubicBezier';
    return value.every((v) => typeof v === 'string') ? 'fontFamily' : 'shadow';
  }
  if (!isRecord(value)) return undefined;
  if ('colorSpace' in value) return 'color';
  if ('offsetX' in value) return 'shadow';
  if (value.unit === 'ms' || value.unit === 's') return 'duration';
  return 'unit' in value ? 'dimension' : undefined;
}

function modeValues(token: Node, create: boolean): Node | undefined {
  if (!isRecord(token.$extensions)) {
    if (!create) return undefined;
    token.$extensions = {};
  }
  const ext = token.$extensions as Node;
  if (!isRecord(ext[EXTENSION_KEY])) {
    if (!create) return undefined;
    ext[EXTENSION_KEY] = {};
  }
  const own = ext[EXTENSION_KEY] as Node;
  if (!isRecord(own.mode)) {
    if (!create) return undefined;
    own.mode = {};
  }
  return own.mode as Node;
}

function clearModes(token: Node) {
  if (!modeValues(token, false)) return;
  const ext = token.$extensions as Node;
  const own = ext[EXTENSION_KEY] as Node;
  delete own.mode;
  if (Object.keys(own).length === 0) delete ext[EXTENSION_KEY];
  if (Object.keys(ext).length === 0) delete token.$extensions;
}

/** Drops groups left without tokens; returns true when `node` itself became empty. */
function prune(node: Node): boolean {
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$') || !isRecord(child) || '$value' in child) continue;
    if (prune(child)) delete node[key];
  }
  return Object.keys(node).every((k) => k.startsWith('$'));
}

/** Path segments, refusing names that are not token names or could reach an object prototype. */
function segments(path: string): string[] {
  const parts = path.split('.');
  if (parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p) || p === '__proto__')) {
    fail(
      path,
      `"${path}" is not a token path: use dot-separated names of letters, digits, "-" and "_".`,
    );
  }
  return parts;
}

/**
 * Applies `patch` to a copy of `theme` (see `TokenPatch`). A new token gets a `$type` inferred
 * from its value unless a base theme already types it; a per-mode value on a new token keeps the
 * base theme's value in the other modes. Throws `ThemeGraftError` for a path that is not a token
 * path, that crosses a token, or that removes a token the theme does not define itself.
 */
export function patchTheme(
  theme: unknown,
  patch: TokenPatch,
  options: ResolveOptions = {},
): ThemeDocument {
  if (!isRecord(theme)) fail('', 'A theme must be a JSON object.');
  const doc = structuredClone(theme) as Node;
  const current = analyzeTheme(doc, options).resolved;
  const known = new Map(current?.tokens.map((t) => [t.path, t]));
  const { modes, defaultMode } = modesOf(doc);

  for (const [path, value] of Object.entries(patch)) {
    const parts = segments(path);
    let parent = doc;
    for (const [i, part] of parts.slice(0, -1).entries()) {
      const at = parts.slice(0, i + 1).join('.');
      const next = Object.hasOwn(parent, part) ? parent[part] : undefined;
      if (next === undefined) {
        if (value === null) fail(path, `"${path}" is not defined in this theme.`);
        parent[part] = {};
      } else if (!isRecord(next) || '$value' in next) {
        fail(path, `"${at}" is a token, so "${path}" cannot be a token inside it.`);
      }
      parent = parent[part] as Node;
    }
    const key = parts.at(-1)!;
    const existing = Object.hasOwn(parent, key) ? parent[key] : undefined;
    if (existing !== undefined && !(isRecord(existing) && '$value' in existing)) {
      fail(path, `"${path}" is a group of tokens, not a token.`);
    }
    if (value === null) {
      if (existing === undefined) {
        fail(
          path,
          `"${path}" is not defined in this theme${known.has(path) ? ' (it comes from a base theme)' : ''}.`,
        );
      }
      delete parent[key];
      continue;
    }
    if (isRecord(value) && '$value' in value) {
      parent[key] = structuredClone(value);
      continue;
    }
    const token = (existing as Node | undefined) ?? {};
    const base = known.get(path);
    if (isPerMode(value)) {
      if (existing === undefined) {
        const valueIn = (m: ThemeMode) => (m in value ? value[m] : base?.values[m]);
        token.$value = valueIn(defaultMode) ?? Object.values(value)[0];
        for (const m of modes) {
          const v = valueIn(m);
          if (m !== defaultMode && v !== undefined && !same(v, token.$value))
            modeValues(token, true)![m] = v;
        }
      } else {
        for (const [m, v] of Object.entries(value)) modeValues(token, true)![m] = v;
      }
    } else {
      token.$value = value;
      clearModes(token);
    }
    if (existing === undefined && !base) {
      const type = inferType(path, token.$value);
      if (type) token.$type = type;
    }
    parent[key] = token;
  }
  prune(doc);
  return doc as ThemeDocument;
}

/** A new theme document: metadata, `extends`, then `tokens` applied with `patchTheme`. */
export function createTheme(input: NewTheme, options: ResolveOptions = {}): ThemeDocument {
  const meta: Node = {
    contract: '0.1',
    id: input.id,
    name: input.name,
    version: input.version ?? '1.0.0',
    modes: input.modes ?? [...THEME_MODES],
  };
  for (const key of [
    'defaultMode',
    'extends',
    'description',
    'author',
    'license',
    'tags',
  ] as const) {
    if (input[key] !== undefined) meta[key] = input[key];
  }
  const doc: Node = { $extensions: { [EXTENSION_KEY]: meta } };
  if (input.description) doc.$description = input.description;
  return patchTheme(doc, input.tokens ?? {}, options);
}

/**
 * Validates a theme and, unless `fixContrast` is false, repairs every contract pair that fails
 * WCAG 2.2 AA by moving the foreground token's lightness (backgrounds stay). Repaired values are
 * written into the theme as per-mode values. Never throws for an invalid theme: see `ok`.
 */
export function authorTheme(
  theme: unknown,
  options: ResolveOptions & { fixContrast?: boolean } = {},
): AuthorResult {
  let doc = theme;
  let analysis = analyzeTheme(doc, options);
  const fixes: ContrastFix[] = [];
  if (analysis.resolved && options.fixContrast !== false) {
    const patch: Record<string, Record<string, string>> = {};
    for (const mode of analysis.resolved.modes) {
      for (const fix of fixContrastPairs(pairColors(analysis.resolved, mode), mode)) {
        fixes.push(fix);
        (patch[fix.token] ??= {})[mode] = fix.to;
      }
    }
    if (fixes.length) {
      doc = patchTheme(doc, patch, options);
      analysis = analyzeTheme(doc, options);
    }
  }
  const { errors, warnings, resolved } = analysis;
  const contrast = resolved ? checkContrast(resolved) : [];
  const missing = new Set(
    warnings.filter((w) => w.code === 'MISSING_REQUIRED_TOKEN').map((w) => w.path),
  );
  return {
    theme: doc as ThemeDocument,
    ok: errors.length === 0,
    complete: errors.length === 0 && !REQUIRED_TOKENS.some((p) => missing.has(p)),
    accessible: resolved !== undefined && contrast.every((c) => c.pass),
    errors,
    warnings,
    contrast,
    fixes,
    ...(resolved ? { resolved } : {}),
  };
}

/**
 * A resolved theme as a standalone document: no `extends`, no aliases, every token with its
 * `$type`, its default-mode `$value` and per-mode values where they differ.
 */
export function standaloneTheme(
  resolved: ResolvedTheme,
  meta: Partial<ThemeMeta> = {},
): ThemeDocument {
  const own: Partial<ThemeMeta> = { ...resolved.meta, ...meta };
  delete own.extends;
  const doc: Node = { $extensions: { [EXTENSION_KEY]: own } };
  if (own.description) doc.$description = own.description;
  for (const token of resolved.tokens) {
    const parts = token.path.split('.');
    let node = doc;
    for (const part of parts.slice(0, -1)) node = (node[part] ??= {}) as Node;
    const value = token.values[resolved.defaultMode];
    const out: Node = { $type: token.type, $value: value };
    if (token.description !== undefined) out.$description = token.description;
    if (token.deprecated !== undefined) out.$deprecated = token.deprecated;
    for (const m of resolved.modes) {
      if (m !== resolved.defaultMode && !same(token.values[m], value))
        modeValues(out, true)![m] = token.values[m];
    }
    node[parts.at(-1)!] = out;
  }
  return doc as ThemeDocument;
}

/** Token-by-token differences between two resolved themes, per mode. */
export function diffThemes(a: ResolvedTheme, b: ResolvedTheme): ThemeDiff {
  const right = new Map(b.tokens.map((t) => [t.path, t]));
  const left = new Set(a.tokens.map((t) => t.path));
  const modes = [...new Set([...a.modes, ...b.modes])];
  const diff: ThemeDiff = {
    added: b.tokens.filter((t) => !left.has(t.path)).map((t) => t.path),
    removed: a.tokens.filter((t) => !right.has(t.path)).map((t) => t.path),
    changed: [],
    unchanged: 0,
  };
  for (const token of a.tokens) {
    const other = right.get(token.path);
    if (!other) continue;
    const before = diff.changed.length;
    if (token.type !== other.type) {
      diff.changed.push({ path: token.path, from: token.type, to: other.type });
    }
    for (const mode of modes) {
      const from = token.values[mode];
      const to = other.values[mode];
      if (!same(from, to)) diff.changed.push({ path: token.path, mode, from, to });
    }
    if (diff.changed.length === before) diff.unchanged++;
  }
  return diff;
}
