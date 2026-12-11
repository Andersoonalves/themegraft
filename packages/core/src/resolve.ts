import {
  DERIVED_TOKENS,
  EXTENSION_KEY,
  REQUIRED_TOKENS,
  SUPPORTED_CONTRACTS,
  TEXT_TRANSFORM_TOKENS,
  TEXT_TRANSFORMS,
  THEME_MODES,
  TOKEN_TYPES,
} from './constants.js';
import { toHex, type Rgb } from './color.js';
import { cssVarName } from './compile.js';
import { colorToRgb } from './contrast.js';
import { DERIVED_COLOR_PATHS, deriveColors } from './derived-colors.js';
import { ALIAS_PATTERN, VALUE_HINTS, themeMetaSchema, valueSchemas } from './schema.js';
import type {
  IssueCode,
  ResolvedTheme,
  ResolvedToken,
  ThemeIssue,
  ThemeMeta,
  ThemeMode,
  TokenOverrides,
  TokenType,
} from './types.js';

export interface ResolveOptions {
  /** Themes that `extends` may name, matched by their `id`. */
  themes?: readonly unknown[];
  /** User/tenant overrides, applied after the theme's own tokens (ADR 0011). */
  overrides?: TokenOverrides;
}

/** Thrown by `resolveTheme`/`compileCss` when the theme is invalid. Holds the same issues `validateTheme` reports. */
export class ThemeGraftError extends Error {
  readonly issues: ThemeIssue[];
  constructor(issues: ThemeIssue[]) {
    super(
      `Invalid theme:\n${issues.map((i) => `- [${i.code}] ${i.path || '(root)'}: ${i.message}`).join('\n')}`,
    );
    this.name = 'ThemeGraftError';
    this.issues = issues;
  }
}

const NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const META_PATH = `$extensions.${EXTENSION_KEY}`;

interface RawToken {
  type?: TokenType;
  value: unknown;
  modes: Record<string, unknown>;
  description?: string;
  deprecated?: boolean | string;
}

interface Cell {
  type?: TokenType;
  values: Partial<Record<ThemeMode, unknown>>;
  description?: string;
  deprecated?: boolean | string;
  label: string;
}

type Resolved = { ok: true; value: unknown; type?: TokenType | undefined } | { ok: false };

interface Collector {
  errors: ThemeIssue[];
  warnings: ThemeIssue[];
  seen: Set<string>;
}

export interface Analysis {
  errors: ThemeIssue[];
  warnings: ThemeIssue[];
  resolved?: ResolvedTheme;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const aliasOf = (v: unknown): string | undefined =>
  typeof v === 'string' ? ALIAS_PATTERN.exec(v)?.[1]?.trim() : undefined;

const preview = (v: unknown): string => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

function report(
  c: Collector,
  list: 'errors' | 'warnings',
  code: IssueCode,
  path: string,
  message: string,
) {
  const key = `${code}|${path}|${message}`;
  if (c.seen.has(key)) return;
  c.seen.add(key);
  c[list].push({ code, path, message });
}

function metaOf(doc: unknown): Record<string, unknown> | undefined {
  if (!isRecord(doc) || !isRecord(doc.$extensions)) return undefined;
  const ext = doc.$extensions[EXTENSION_KEY];
  return isRecord(ext) ? ext : undefined;
}

function checkMeta(
  doc: Record<string, unknown>,
  c: Collector,
  label: string,
): ThemeMeta | undefined {
  const ext = metaOf(doc);
  if (!ext) {
    report(
      c,
      'errors',
      'MISSING_EXTENSION',
      META_PATH,
      `Missing $extensions["${EXTENSION_KEY}"] with contract, id, name, version and modes${label}.`,
    );
    return undefined;
  }
  let ok = true;
  const parsed = themeMetaSchema.safeParse(ext);
  if (!parsed.success) {
    ok = false;
    for (const issue of parsed.error.issues) {
      const field = issue.path.join('.');
      const missing = issue.path.length === 1 && ext[String(issue.path[0])] === undefined;
      const message =
        field === 'id' || field.startsWith('extends.')
          ? `Theme ids must be lowercase letters, digits and dashes, e.g. "my-theme"${label}.`
          : `${issue.message}${label}.`;
      report(
        c,
        'errors',
        missing ? 'MISSING_EXTENSION' : 'INVALID_VALUE',
        `${META_PATH}.${field}`,
        missing ? `Missing required field "${field}"${label}.` : message,
      );
    }
  }
  if (
    typeof ext.contract === 'string' &&
    !(SUPPORTED_CONTRACTS as readonly string[]).includes(ext.contract)
  ) {
    ok = false;
    report(
      c,
      'errors',
      'UNSUPPORTED_CONTRACT',
      `${META_PATH}.contract`,
      `Contract "${ext.contract}" is not supported by this @themegraft/core (supported: ${SUPPORTED_CONTRACTS.join(', ')})${label}.`,
    );
  }
  const modes = Array.isArray(ext.modes) ? ext.modes : [];
  modes.forEach((m, i) => {
    if (!(THEME_MODES as readonly unknown[]).includes(m)) {
      ok = false;
      report(
        c,
        'errors',
        'UNKNOWN_MODE',
        `${META_PATH}.modes.${i}`,
        `Unknown mode ${preview(m)}; v0.1 supports ${THEME_MODES.join(', ')}${label}.`,
      );
    }
  });
  if (ext.defaultMode !== undefined && !modes.includes(ext.defaultMode)) {
    ok = false;
    report(
      c,
      'errors',
      'UNKNOWN_MODE',
      `${META_PATH}.defaultMode`,
      `defaultMode ${preview(ext.defaultMode)} is not one of the theme's modes${label}.`,
    );
  }
  return ok && parsed.success ? (parsed.data as ThemeMeta) : undefined;
}

function flattenTheme(
  doc: Record<string, unknown>,
  modes: readonly string[],
  c: Collector,
  label: string,
): Map<string, RawToken> {
  const out = new Map<string, RawToken>();
  const walk = (node: Record<string, unknown>, prefix: string, inherited?: TokenType) => {
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$')) continue;
      const path = prefix ? `${prefix}.${key}` : key;
      if (!NAME_PATTERN.test(key)) {
        report(
          c,
          'errors',
          'INVALID_VALUE',
          path,
          `Token and group names may contain only letters, digits, "-" and "_"${label}.`,
        );
        continue;
      }
      if (!isRecord(child)) {
        report(
          c,
          'errors',
          'INVALID_VALUE',
          path,
          `Expected a token (object with $value) or a group, got ${preview(child)}${label}.`,
        );
        continue;
      }
      const declared = child.$type;
      if (declared !== undefined && !(TOKEN_TYPES as readonly unknown[]).includes(declared)) {
        report(
          c,
          'errors',
          'INVALID_TYPE',
          path,
          `Unsupported $type ${preview(declared)}; v0.1 supports ${TOKEN_TYPES.join(', ')}${label}.`,
        );
        continue;
      }
      const type = (declared as TokenType | undefined) ?? inherited;
      if (!('$value' in child)) {
        walk(child, path, type);
        continue;
      }
      const ext = isRecord(child.$extensions) ? child.$extensions[EXTENSION_KEY] : undefined;
      const modeValues = isRecord(ext) && isRecord(ext.mode) ? ext.mode : {};
      for (const m of Object.keys(modeValues)) {
        if (!modes.includes(m)) {
          report(
            c,
            'errors',
            'UNKNOWN_MODE',
            `${path}.$extensions.${EXTENSION_KEY}.mode.${m}`,
            `Value for mode "${m}", which the theme does not declare (modes: ${modes.join(', ')})${label}.`,
          );
        }
      }
      const raw: RawToken = { value: child.$value, modes: modeValues };
      if (type) raw.type = type;
      if (typeof child.$description === 'string') raw.description = child.$description;
      if (typeof child.$deprecated === 'boolean' || typeof child.$deprecated === 'string') {
        raw.deprecated = child.$deprecated;
      }
      out.set(path, raw);
    }
  };
  walk(doc, '');
  return out;
}

function collectBases(
  meta: ThemeMeta,
  registry: Map<string, Record<string, unknown>>,
  c: Collector,
  chain: string[],
  layers: { tokens: Map<string, RawToken>; modes: string[]; label: string }[],
) {
  (meta.extends ?? []).forEach((id, i) => {
    const path = `${META_PATH}.extends.${i}`;
    if (chain.includes(id)) {
      report(
        c,
        'errors',
        'CIRCULAR_REFERENCE',
        path,
        `Circular extends: ${[...chain, id].join(' → ')}.`,
      );
      return;
    }
    const base = registry.get(id);
    if (!base) {
      report(
        c,
        'errors',
        'UNRESOLVED_REFERENCE',
        path,
        `Base theme "${id}" was not found; pass it in options.themes.`,
      );
      return;
    }
    const label = ` (in base theme "${id}")`;
    const baseMeta = checkMeta(base, c, label);
    if (!baseMeta) return;
    collectBases(baseMeta, registry, c, [...chain, id], layers);
    layers.push({
      tokens: flattenTheme(base, baseMeta.modes, c, label),
      modes: baseMeta.modes,
      label,
    });
  });
}

/** Validates, composes and resolves a theme in one pass. Shared by `validateTheme` and `resolveTheme`. */
export function analyzeTheme(
  input: unknown,
  options: ResolveOptions & { strict?: boolean } = {},
): Analysis {
  const c: Collector = { errors: [], warnings: [], seen: new Set() };
  const done = (resolved?: ResolvedTheme): Analysis =>
    resolved && c.errors.length === 0
      ? { errors: c.errors, warnings: c.warnings, resolved }
      : { errors: c.errors, warnings: c.warnings };

  if (!isRecord(input)) {
    report(c, 'errors', 'INVALID_VALUE', '', 'A theme must be a JSON object.');
    return done();
  }
  const meta = checkMeta(input, c, '');
  const registry = new Map<string, Record<string, unknown>>();
  for (const t of options.themes ?? []) {
    const id = metaOf(t)?.id;
    if (typeof id === 'string' && isRecord(t)) registry.set(id, t);
  }

  // 1. Layers, low → high precedence: bases in `extends` order, then the theme itself.
  const layers: { tokens: Map<string, RawToken>; modes: string[]; label: string }[] = [];
  if (meta) collectBases(meta, registry, c, [meta.id], layers);
  const ownModes: string[] = meta?.modes ?? [...THEME_MODES];
  layers.push({ tokens: flattenTheme(input, ownModes, c, ''), modes: ownModes, label: '' });
  if (!meta) return done();

  const modes = meta.modes;
  const defaultMode = meta.defaultMode ?? (modes.includes('light') ? 'light' : modes[0]!);

  // 2. Merge: a token from a higher layer replaces the lower one (base value, then mode values).
  const cells = new Map<string, Cell>();
  for (const layer of layers) {
    for (const [path, raw] of layer.tokens) {
      const prev = cells.get(path);
      const cell: Cell = { values: {}, label: layer.label };
      const type = raw.type ?? prev?.type;
      if (type) cell.type = type;
      const description = raw.description ?? prev?.description;
      if (description !== undefined) cell.description = description;
      if (raw.deprecated !== undefined) cell.deprecated = raw.deprecated;
      for (const m of modes) cell.values[m] = raw.value;
      for (const [m, v] of Object.entries(raw.modes)) {
        if ((modes as string[]).includes(m)) cell.values[m as ThemeMode] = v;
      }
      cells.set(path, cell);
    }
  }

  // 2b. A contract-complete theme gets the default of each optional personality token it leaves
  // out (ADR 0020). Incomplete themes (partials, fragments) stay exactly as written.
  const derived = new Set<string>();
  const complete = REQUIRED_TOKENS.every((p) => cells.has(p));
  for (const d of complete ? DERIVED_TOKENS : []) {
    if (cells.has(d.path)) continue;
    const ref = aliasOf(d.value);
    if (ref !== undefined && !cells.has(ref)) continue;
    const cell: Cell = { type: d.type, values: {}, label: ' (contract default)' };
    for (const m of modes) cell.values[m] = d.value;
    cells.set(d.path, cell);
    derived.add(d.path);
  }

  // 3. Overrides: whole value, or only the modes given as { light?, dark? }.
  for (const [path, value] of Object.entries(options.overrides ?? {})) {
    let cell = cells.get(path);
    if (!cell && complete && DERIVED_COLOR_PATHS.has(path)) {
      // A computed colour (ADR 0021) can be overridden like a token the theme sets.
      cell = { type: 'color', values: {}, label: '' };
      cells.set(path, cell);
    }
    if (!cell) {
      report(
        c,
        'errors',
        'INVALID_VALUE',
        path,
        `Override targets "${path}", which is not a token of this theme.`,
      );
      continue;
    }
    cell.label = ' (in overrides)';
    const perMode =
      isRecord(value) &&
      Object.keys(value).length > 0 &&
      Object.keys(value).every((k) => (THEME_MODES as readonly string[]).includes(k));
    if (!perMode) {
      for (const m of modes) cell.values[m] = value;
      continue;
    }
    for (const [m, v] of Object.entries(value)) {
      if ((modes as string[]).includes(m)) cell.values[m as ThemeMode] = v;
      else
        report(
          c,
          'errors',
          'UNKNOWN_MODE',
          path,
          `Override sets mode "${m}", which the theme does not declare (modes: ${modes.join(', ')}).`,
        );
    }
  }

  // 4. Types: own/inherited $type, else the type of the aliased token.
  const typeOf = (path: string, seen: Set<string>): TokenType | undefined => {
    const cell = cells.get(path);
    if (!cell || seen.has(path)) return undefined;
    if (cell.type) return cell.type;
    seen.add(path);
    const ref = aliasOf(cell.values[defaultMode]);
    return ref ? typeOf(ref, seen) : undefined;
  };

  // 5. Literal values must match their type.
  const types = new Map<string, TokenType>();
  for (const [path, cell] of cells) {
    const type = typeOf(path, new Set());
    if (!type) {
      if (!aliasOf(cell.values[defaultMode])) {
        report(
          c,
          'errors',
          'INVALID_TYPE',
          path,
          `Token has no $type (set it on the token or a parent group)${cell.label}.`,
        );
      }
      continue;
    }
    types.set(path, type);
    for (const m of modes) {
      const v = cell.values[m];
      if (aliasOf(v) !== undefined || valueSchemas[type].safeParse(v).success) continue;
      report(
        c,
        'errors',
        'INVALID_VALUE',
        path,
        `Invalid ${type}: expected ${VALUE_HINTS[type]}, got ${preview(v)}${cell.label}.`,
      );
    }
  }

  // 6. Aliases, resolved after merging so overrides flow through them (ADR 0011).
  const memo = new Map<string, Resolved>();
  const resolveRef = (ref: string, mode: ThemeMode, stack: string[], from: string): Resolved => {
    if (!cells.has(ref)) {
      report(
        c,
        'errors',
        'UNRESOLVED_REFERENCE',
        from,
        `Reference "{${ref}}" does not match any token${cells.get(from)?.label ?? ''}.`,
      );
      return { ok: false };
    }
    if (stack.includes(ref)) {
      const cycle = [...stack.slice(stack.indexOf(ref)), ref].join(' → ');
      report(c, 'errors', 'CIRCULAR_REFERENCE', from, `Circular reference: ${cycle}.`);
      return { ok: false };
    }
    return resolveCell(ref, mode, stack);
  };
  const expect = (
    r: Resolved,
    type: TokenType | undefined,
    from: string,
    ref: string,
  ): Resolved => {
    if (r.ok && type && r.type && r.type !== type) {
      report(
        c,
        'errors',
        'INVALID_TYPE',
        from,
        `A ${type} cannot reference "{${ref}}", which is a ${r.type}.`,
      );
      return { ok: false };
    }
    return r;
  };
  const resolveCell = (path: string, mode: ThemeMode, stack: string[]): Resolved => {
    const key = `${mode}\u0000${path}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const type = types.get(path);
    const raw = cells.get(path)!.values[mode];
    const ref = aliasOf(raw);
    const inner = [...stack, path];
    let result: Resolved;
    if (ref !== undefined) {
      const r = expect(resolveRef(ref, mode, inner, path), type, path, ref);
      result = r.ok ? { ok: true, value: r.value, type: type ?? r.type } : r;
    } else if (type === 'shadow' && (isRecord(raw) || Array.isArray(raw))) {
      let ok = true;
      const layer = (l: unknown) => {
        if (!isRecord(l)) return l;
        const out: Record<string, unknown> = { ...l };
        for (const field of ['color', 'offsetX', 'offsetY', 'blur', 'spread']) {
          const sub = aliasOf(l[field]);
          if (sub === undefined) continue;
          const r = expect(
            resolveRef(sub, mode, inner, path),
            field === 'color' ? 'color' : 'dimension',
            path,
            sub,
          );
          if (r.ok) out[field] = r.value;
          else ok = false;
        }
        return out;
      };
      const value = Array.isArray(raw) ? raw.map(layer) : layer(raw);
      result = ok ? { ok: true, value, type } : { ok: false };
    } else {
      result = { ok: true, value: raw, type };
    }
    memo.set(key, result);
    return result;
  };

  const tokens: ResolvedToken[] = [];
  for (const [path, cell] of cells) {
    const values: ResolvedToken['values'] = {};
    let type = types.get(path);
    for (const m of modes) {
      const r = resolveCell(path, m, []);
      if (r.ok) {
        values[m] = r.value;
        type ??= r.type;
      }
    }
    // Untyped alias whose target failed: the target's error is already reported.
    if (!type) continue;
    const token: ResolvedToken = { path, type, values };
    if (cell.description !== undefined) token.description = cell.description;
    if (cell.deprecated !== undefined && cell.deprecated !== false) {
      token.deprecated = cell.deprecated;
      report(
        c,
        'warnings',
        'DEPRECATED_TOKEN',
        path,
        `Token is deprecated${typeof cell.deprecated === 'string' ? `: ${cell.deprecated}` : ''}.`,
      );
    }
    tokens.push(token);
  }

  // 6b. Optional colour roles computed from the resolved colours (ADR 0021), mode by mode, for a
  // contract-complete theme that leaves them out.
  if (complete) {
    const added = new Map<string, Partial<Record<ThemeMode, string>>>();
    for (const m of modes) {
      const colors: Record<string, Rgb> = {};
      for (const t of tokens) {
        const rgb = t.type === 'color' ? colorToRgb(t.values[m]) : undefined;
        if (rgb) colors[t.path] = rgb;
      }
      for (const [path, rgb] of Object.entries(deriveColors(colors))) {
        if (cells.has(path)) continue;
        added.set(path, { ...added.get(path), [m]: toHex(rgb) });
      }
    }
    for (const [path, values] of added) {
      if (modes.every((m) => values[m] !== undefined)) tokens.push({ path, type: 'color', values });
    }
  }

  // 7. Two paths must not compile to the same CSS variable (`a.bC` and `a.b-c`).
  const varNames = new Map<string, string>();
  for (const path of cells.keys()) {
    const name = cssVarName(path);
    const other = varNames.get(name);
    if (other === undefined) varNames.set(name, path);
    else
      report(
        c,
        'errors',
        'INVALID_VALUE',
        path,
        `Tokens "${other}" and "${path}" both compile to ${name}; rename one of them.`,
      );
  }

  // 7b. Personality tokens a theme sets must have the contract's type (and a text-transform
  // keyword where one is expected); errors in strict mode, warnings otherwise.
  const expected = (path: string, message: string) =>
    report(c, options.strict ? 'errors' : 'warnings', 'INVALID_TYPE', path, message);
  for (const d of DERIVED_TOKENS) {
    if (derived.has(d.path)) continue;
    const type = types.get(d.path);
    if (type && type !== d.type) {
      expected(
        d.path,
        `"${d.path}" should be a ${d.type} (contract ${meta.contract}), not a ${type}.`,
      );
    }
  }
  for (const path of TEXT_TRANSFORM_TOKENS) {
    const token = tokens.find((t) => t.path === path);
    const bad =
      token &&
      Object.values(token.values).find((v) => !(TEXT_TRANSFORMS as readonly unknown[]).includes(v));
    if (bad !== undefined) {
      expected(
        path,
        `"${path}" must be one of ${TEXT_TRANSFORMS.join(', ')}, got ${preview(bad)}.`,
      );
    }
  }

  // 8. Contract level 1: every required token present (after composition).
  for (const path of REQUIRED_TOKENS) {
    if (cells.has(path)) continue;
    report(
      c,
      options.strict ? 'errors' : 'warnings',
      'MISSING_REQUIRED_TOKEN',
      path,
      `Required token "${path}" is missing (contract ${meta.contract}, level 1).`,
    );
  }

  return done({ id: meta.id, meta, modes, defaultMode, tokens });
}

/**
 * Composes (`extends`, then overrides) and resolves aliases into one concrete value per mode.
 * Throws `ThemeGraftError` if the theme is invalid; use `validateTheme` to get issues as values.
 */
export function resolveTheme(theme: unknown, options: ResolveOptions = {}): ResolvedTheme {
  const { errors, resolved } = analyzeTheme(theme, options);
  if (!resolved) throw new ThemeGraftError(errors);
  return resolved;
}
