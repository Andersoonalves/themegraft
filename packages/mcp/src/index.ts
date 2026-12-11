// ThemeGraft MCP server (ADR 0010, 0015). Every tool is a thin wrapper over @themegraft/core and
// @themegraft/extract: no theme logic here, no LLM call unless a caller asks for `ai` and the
// server has a key.
import { lstat, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  AXES,
  AXIS_NAMES,
  axesCss,
  axisAttribute,
  authorTheme,
  checkContrast,
  compileCss,
  CONTRAST_PAIRS,
  createTheme,
  cssVarName,
  diffThemes,
  patchTheme,
  REQUIRED_TOKENS,
  resolveTheme,
  standaloneTheme,
  SUPPORTED_CONTRACTS,
  ThemeGraftError,
  THEME_MODES,
  validateTheme,
  type AuthorResult,
  type ThemeMode,
} from '@themegraft/core';
import { OFFICIAL_THEMES } from '@themegraft/core/themes';
import {
  ExtractError,
  extractFromImage,
  extractFromUrl,
  summarizeExtraction,
  type ExtractResult,
} from '@themegraft/extract';
import { z } from 'zod';
import {
  authoringGuide,
  contrastPairsText,
  REQUIRED_TOKEN_TYPES,
  computedColorsText,
  personalityTokensText,
  requiredTokensText,
} from './guide.js';
import pkg from '../package.json' with { type: 'json' };

// require, not `import … with { type: 'json' }`: the bundler drops the attribute on external imports.
const schema: unknown = createRequire(import.meta.url)('@themegraft/core/schema.json');

/** Official themes, bundled at build time (re-exported from `@themegraft/core/themes`). */
export { OFFICIAL_THEMES };

export interface ServerOptions {
  /** Directory that image paths are read from and files are written to. Default: cwd. */
  root?: string;
  /** Allow tools to write files (only inside `root`). Default false: read-only. */
  allowWrite?: boolean;
  /** Allow `extract_theme_from_url` to open web pages. Default false. */
  allowNetwork?: boolean;
  /** Also allow loopback, private and link-local addresses. Default false (SSRF guard). */
  allowPrivateNetwork?: boolean;
  /** Page load timeout for URL extraction, ms. Default 30 000. */
  timeoutMs?: number;
}

/** A refusal or bad input: reported to the client as a tool error, never thrown further. */
class ToolError extends Error {}

const MAX_THEME_CHARS = 1_000_000;
const MAX_IMAGE_BASE64 = 28_000_000; // ~20 MB decoded, the extractor's own limit
const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] });
const json = (v: unknown) => text(JSON.stringify(v, null, 2));

function parseTheme(theme: unknown): unknown {
  if (typeof theme !== 'string') return theme;
  if (theme.length > MAX_THEME_CHARS) throw new ToolError('Theme JSON is larger than 1 MB.');
  try {
    return JSON.parse(theme);
  } catch (error) {
    throw new ToolError(`Theme is not valid JSON: ${(error as Error).message}`);
  }
}

const themeInput = z
  .union([z.string(), z.record(z.string(), z.unknown())])
  .describe(
    'A theme document (DTCG JSON with $extensions["dev.themegraft"]), as an object or a JSON string.',
  );
const outputPath = z
  .string()
  .optional()
  .describe(
    'Optional file to write, relative to the server root. Needs the server started with --allow-write; paths outside the root are refused.',
  );

const tokenPatch = z
  .record(z.string(), z.unknown())
  .optional()
  .describe(
    'Tokens by dot path. Value: a literal ("#1d4ed8", "8px", 600), an alias ("{color.brand.600}"), per mode ({ "light": "#1d4ed8", "dark": "#93c5fd" }), a full token ({ "$type": "color", "$value": "#1d4ed8" }) or null to remove a token the theme defines.',
  );
const fixContrast = z
  .boolean()
  .optional()
  .describe('Repair contrast pairs that fail WCAG AA (default true). false: only report them.');
const standalone = z
  .boolean()
  .optional()
  .describe('Return a file with no extends and no aliases (every value resolved).');
const sourceShape = {
  theme: themeInput.optional(),
  id: z.string().optional().describe('Official theme id, instead of theme.'),
  path: z.string().optional().describe('Theme JSON file under the server root, instead of theme.'),
};
type Source = { theme?: unknown; id?: string | undefined; path?: string | undefined };

/** Builds the server. Connect it to a transport (stdio in `cli.ts`, in-memory in tests). */
export function createServer(options: ServerOptions = {}): McpServer {
  const rootPromise = realpath(resolve(options.root ?? process.cwd()));
  const server = new McpServer(
    { name: 'themegraft', version: pkg.version },
    {
      instructions:
        "ThemeGraft themes are DTCG token files compiled to CSS variables (--tg-*). To write or edit a theme, use create_theme / update_tokens / compose_theme rather than hand-written JSON: they validate against the contract and repair WCAG AA contrast (read themegraft://authoring-guide first). Use list_themes/get_theme to see official themes, get_tokens / check_contrast / compare_themes to inspect, validate_theme before build_css, and extract_theme_from_url / extract_theme_from_image to start a theme from a website or a picture. Extracted themes are a starting point: review the report (source and confidence of each value). Copying another organisation's identity can infringe its rights.",
    },
  );

  /** Resolves `p` inside the root, following symlinks; refuses anything that escapes it. */
  async function inside(p: string, forWrite: boolean): Promise<string> {
    const root = await rootPromise;
    const target = resolve(root, p);
    // For a new file, the existing parent decides; an existing file must resolve inside too.
    const real = await realpath(target).catch(async () => {
      if (!forWrite) throw new ToolError(`Cannot read "${p}".`);
      // A dangling symlink would let writeFile create its target, wherever that is.
      if ((await lstat(target).catch(() => undefined))?.isSymbolicLink()) {
        throw new ToolError(`"${p}" is a broken symbolic link.`);
      }
      const parent = await realpath(dirname(target)).catch(() => {
        throw new ToolError(`Folder of "${p}" does not exist.`);
      });
      return resolve(parent, relative(dirname(target), target));
    });
    const rel = relative(root, real);
    if (rel === '' || isAbsolute(rel) || rel.split(sep).includes('..')) {
      throw new ToolError(`"${p}" is outside the server root; only files under it are allowed.`);
    }
    return real;
  }

  async function write(path: string, content: string): Promise<string> {
    if (!options.allowWrite) {
      throw new ToolError('Writing files is disabled; start the server with --allow-write.');
    }
    const file = await inside(path, true);
    if (
      await stat(file).then(
        (s) => !s.isFile(),
        () => false,
      )
    ) {
      throw new ToolError(`"${path}" exists and is not a file.`);
    }
    await writeFile(file, content);
    return file;
  }

  /** Runs a tool body, turning expected failures into tool errors with a readable message. */
  const guard =
    <A>(fn: (args: A) => Promise<ReturnType<typeof text>>) =>
    async (args: A) => {
      try {
        return await fn(args);
      } catch (error) {
        if (error instanceof ThemeGraftError) {
          return {
            ...text(error.issues.map((i) => `${i.path || '(root)'}: ${i.message}`).join('\n')),
            isError: true,
          };
        }
        const known = error instanceof ToolError || error instanceof ExtractError;
        const message = error instanceof Error ? error.message.split('\n')[0]! : String(error);
        return { ...text(known ? message : `Unexpected error: ${message}`), isError: true };
      }
    };

  async function extraction(result: ExtractResult, path: string | undefined) {
    const theme = `${JSON.stringify(result.theme, null, 2)}\n`;
    const written = path ? await write(path, theme) : undefined;
    return json({
      summary: summarizeExtraction(result).join('\n'),
      ...(written ? { written } : {}),
      theme: result.theme,
      report: result.report,
    });
  }

  server.registerTool(
    'list_themes',
    {
      title: 'List official themes',
      description: 'Lists the official ThemeGraft themes: id, name, description, modes and tags.',
      annotations: { readOnlyHint: true },
    },
    guard(async () =>
      json(
        Object.values(OFFICIAL_THEMES).map((t) => {
          const m = t.$extensions['dev.themegraft'];
          return {
            id: m.id,
            name: m.name,
            description: t.$description,
            modes: m.modes,
            tags: m.tags,
          };
        }),
      ),
    ),
  );

  server.registerTool(
    'list_axes',
    {
      title: 'List customization axes',
      description:
        'Lists the customization axes (ADR 0021): parts of the look an app or its users switch on top of any theme at runtime (density, corners, text size, typeface, text spacing, shadows, borders, focus ring, motion, buttons, fields, cards, sidebar, badges, tables, contrast). Each axis is an attribute (data-tg-<axis>="<preset>") on <html> or any element; every preset lists the CSS variables it sets. Set includeCss to also get the stylesheet (the same as @themegraft/core/axes.css).',
      inputSchema: {
        includeCss: z.boolean().optional().describe('Also return the axes stylesheet.'),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ includeCss }: { includeCss?: boolean | undefined }) =>
      json({
        axes: AXIS_NAMES.map((axis) => ({
          axis,
          label: AXES[axis].label,
          attribute: axisAttribute(axis),
          presets: Object.entries(AXES[axis].values).map(([id, label]) => ({
            id,
            label,
            sets: (AXES[axis].presets as Record<string, Record<string, string>>)[id],
          })),
          ...('system' in AXES[axis] ? { system: AXES[axis].system } : {}),
        })),
        usage:
          'Load @themegraft/core/axes.css (or let the runtime inject it), then set data-tg-density="compact" on <html> or a container; runtime.setAxis(axis, preset) persists the choice. Omit an axis to keep what the theme defines.',
        ...(includeCss ? { css: axesCss() } : {}),
      }),
    ),
  );

  server.registerTool(
    'get_theme',
    {
      title: 'Get an official theme',
      description: 'Returns the full JSON of an official theme by id (see list_themes).',
      inputSchema: { id: z.string().describe('Theme id, for example "minimal".') },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ id }: { id: string }) => {
      const theme = OFFICIAL_THEMES[id];
      if (!theme) {
        throw new ToolError(
          `No official theme "${id}". Known: ${Object.keys(OFFICIAL_THEMES).join(', ')}.`,
        );
      }
      return json(theme);
    }),
  );

  server.registerTool(
    'validate_theme',
    {
      title: 'Validate a theme',
      description:
        'Checks a theme against the ThemeGraft contract: metadata, token types and values, aliases, cycles, extends (official themes only), modes and required tokens. Returns ok, errors and warnings, each with code, path and message.',
      inputSchema: {
        theme: themeInput,
        strict: z.boolean().optional().describe('Treat missing required tokens as errors.'),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async ({ theme, strict }: { theme: unknown; strict?: boolean | undefined }) => {
      const result = validateTheme(parseTheme(theme), {
        strict: !!strict,
        themes: Object.values(OFFICIAL_THEMES),
      });
      return json(result.ok ? { ok: true, warnings: result.warnings } : result);
    }),
  );

  server.registerTool(
    'build_css',
    {
      title: 'Compile a theme to CSS',
      description:
        'Compiles a valid theme (or an official theme by id) to CSS custom properties (--tg-*), one block per mode. Optionally writes the CSS to outputPath.',
      inputSchema: {
        theme: themeInput.optional(),
        id: z.string().optional().describe('Official theme id, instead of theme.'),
        minify: z.boolean().optional(),
        outputPath,
      },
      annotations: { readOnlyHint: false },
    },
    guard(
      async (args: {
        theme?: unknown | undefined;
        id?: string | undefined;
        minify?: boolean | undefined;
        outputPath?: string | undefined;
      }) => {
        const input = args.id !== undefined ? OFFICIAL_THEMES[args.id] : parseTheme(args.theme);
        if (!input) throw new ToolError('Give a theme or an official theme id.');
        const themes = Object.values(OFFICIAL_THEMES);
        const result = validateTheme(input, { themes });
        if (!result.ok) {
          return {
            ...json({ ok: false, errors: result.errors, warnings: result.warnings }),
            isError: true,
          };
        }
        const css = compileCss(resolveTheme(input, { themes }), { minify: !!args.minify });
        if (args.outputPath) {
          return text(`Wrote ${await write(args.outputPath, css)}\n\n${css}`);
        }
        return text(css);
      },
    ),
  );

  /** A theme from exactly one of: an object or JSON string, an official id, a file under the root. */
  async function loadTheme(src: Source, label = ''): Promise<unknown> {
    const given = [src.theme, src.id, src.path].filter((v) => v !== undefined).length;
    if (given !== 1)
      throw new ToolError(`Give exactly one of ${label}theme, ${label}id or ${label}path.`);
    if (src.id !== undefined) {
      const theme = OFFICIAL_THEMES[src.id];
      if (!theme) {
        throw new ToolError(
          `No official theme "${src.id}". Known: ${Object.keys(OFFICIAL_THEMES).join(', ')}.`,
        );
      }
      return theme;
    }
    if (src.path === undefined) return parseTheme(src.theme);
    const file = await inside(src.path, false);
    if ((await stat(file)).size > MAX_THEME_CHARS)
      throw new ToolError('Theme file is larger than 1 MB.');
    return parseTheme(await readFile(file, 'utf8'));
  }

  const officialList = Object.values(OFFICIAL_THEMES);

  /** Resolves a theme against the official ones, or fails with its validation errors. */
  function resolved(theme: unknown, themes: readonly unknown[] = officialList) {
    const result = validateTheme(theme, { themes });
    if (!result.ok) {
      throw new ToolError(
        `Invalid theme: ${result.errors.map((e) => `${e.path || '(root)'}: ${e.message} [${e.code}]`).join('; ')}`,
      );
    }
    return resolveTheme(theme, { themes });
  }

  /** The answer of create_theme, update_tokens and compose_theme. */
  async function authored(
    r: AuthorResult,
    opts: { standalone?: boolean | undefined; outputPath?: string | undefined },
  ) {
    const theme = opts.standalone && r.resolved ? standaloneTheme(r.resolved) : r.theme;
    const meta = r.resolved?.meta;
    const failing = r.contrast.filter((c) => !c.pass);
    const summary = [
      `Theme "${meta?.name ?? '?'}" (${meta?.id ?? '?'}): ${
        r.ok
          ? `valid; ${r.complete ? 'contract complete' : 'required tokens missing (see warnings)'}; ${
              r.accessible
                ? 'every contrast pair passes WCAG AA'
                : `${failing.length} contrast pair(s) fail`
            }.`
          : `${r.errors.length} error(s), not compiled.`
      }`,
      ...r.fixes.map(
        (f) =>
          `Fixed ${f.token} (${f.mode}) on ${f.against}: ${f.from} -> ${f.to}, ${f.ratioBefore}:1 -> ${f.ratioAfter}:1.`,
      ),
    ];
    let written: string | undefined;
    if (opts.outputPath) {
      if (!r.ok) summary.push(`Not written to ${opts.outputPath}: the theme has errors.`);
      else written = await write(opts.outputPath, `${JSON.stringify(theme, null, 2)}\n`);
    }
    const body = json({
      summary: summary.join('\n'),
      ok: r.ok,
      complete: r.complete,
      accessible: r.accessible,
      ...(written ? { written } : {}),
      errors: r.errors,
      warnings: r.warnings,
      fixes: r.fixes,
      contrastFailures: failing,
      theme,
      ...(r.resolved ? { css: compileCss(r.resolved) } : {}),
    });
    return r.ok ? body : { ...body, isError: true };
  }

  const guarantees =
    ' The result is validated against the contract; unless fixContrast is false, every contrast pair that fails WCAG 2.2 AA is repaired by moving the foreground colour (backgrounds stay). Answers with summary, ok, complete, accessible, errors, warnings, fixes, contrastFailures, the theme JSON and its CSS.';

  server.registerTool(
    'create_theme',
    {
      title: 'Create a theme',
      description: `Creates a ThemeGraft theme from a partial token map, usually on top of an official theme (extends). Give only the tokens you want to differ from the base.${guarantees}\n\nTokens are keyed by dot path. Required tokens and their $type:\n${requiredTokensText()}\nOptional personality tokens (fonts, density, inputs, cards, buttons; omitted ones get the default shown):\n${personalityTokensText()}\nContrast pairs:\n${contrastPairsText()}`,
      inputSchema: {
        id: z
          .string()
          .describe('Theme id: lowercase letters, digits and dashes, e.g. "acme-dark".'),
        name: z.string().max(80).describe('Display name.'),
        description: z.string().max(500).optional(),
        extends: z
          .array(z.string())
          .optional()
          .describe(
            `Official themes to build on, lowest precedence first: ${Object.keys(OFFICIAL_THEMES).join(', ')}. Without a base, give every required token.`,
          ),
        modes: z.array(z.enum(THEME_MODES)).optional().describe('Default ["light", "dark"].'),
        defaultMode: z.enum(THEME_MODES).optional(),
        tokens: tokenPatch,
        fixContrast,
        standalone,
        outputPath,
      },
      annotations: { readOnlyHint: false },
    },
    guard(
      async (args: {
        id: string;
        name: string;
        description?: string | undefined;
        extends?: string[] | undefined;
        modes?: ThemeMode[] | undefined;
        defaultMode?: ThemeMode | undefined;
        tokens?: Record<string, unknown> | undefined;
        fixContrast?: boolean | undefined;
        standalone?: boolean | undefined;
        outputPath?: string | undefined;
      }) => {
        const doc = createTheme(
          {
            id: args.id,
            name: args.name,
            ...(args.description ? { description: args.description } : {}),
            ...(args.extends ? { extends: args.extends } : {}),
            ...(args.modes ? { modes: args.modes } : {}),
            ...(args.defaultMode ? { defaultMode: args.defaultMode } : {}),
            tokens: args.tokens ?? {},
          },
          { themes: officialList },
        );
        return authored(
          authorTheme(doc, { themes: officialList, fixContrast: args.fixContrast !== false }),
          args,
        );
      },
    ),
  );

  server.registerTool(
    'update_tokens',
    {
      title: 'Change tokens of a theme',
      description: `Applies a token map to an existing theme (theme JSON, an official id or a file under the server root) and returns the new theme. null removes a token the theme defines.${guarantees}`,
      inputSchema: { ...sourceShape, tokens: tokenPatch, fixContrast, standalone, outputPath },
      annotations: { readOnlyHint: false },
    },
    guard(
      async (
        args: Source & {
          tokens?: Record<string, unknown> | undefined;
          fixContrast?: boolean | undefined;
          standalone?: boolean | undefined;
          outputPath?: string | undefined;
        },
      ) => {
        const doc = patchTheme(await loadTheme(args), args.tokens ?? {}, { themes: officialList });
        return authored(
          authorTheme(doc, { themes: officialList, fixContrast: args.fixContrast !== false }),
          args,
        );
      },
    ),
  );

  server.registerTool(
    'compose_theme',
    {
      title: 'Compose themes into one',
      description: `Layers themes in order (official ids or theme JSON objects; later layers win), applies an optional token map on top and returns one standalone theme (no extends, no aliases).${guarantees}\n\nColour roles a complete theme gets computed when no layer sets them (set one to replace it):\n${computedColorsText()}`,
      inputSchema: {
        id: z.string().describe('Id of the composed theme.'),
        name: z.string().max(80),
        layers: z
          .array(z.union([z.string(), z.record(z.string(), z.unknown())]))
          .min(1)
          .max(8)
          .describe('Official theme ids or theme documents, lowest precedence first.'),
        modes: z.array(z.enum(THEME_MODES)).optional().describe('Default ["light", "dark"].'),
        tokens: tokenPatch,
        fixContrast,
        outputPath,
      },
      annotations: { readOnlyHint: false },
    },
    guard(
      async (args: {
        id: string;
        name: string;
        layers: (string | Record<string, unknown>)[];
        modes?: ThemeMode[] | undefined;
        tokens?: Record<string, unknown> | undefined;
        fixContrast?: boolean | undefined;
        outputPath?: string | undefined;
      }) => {
        const custom = args.layers.filter((l) => typeof l !== 'string');
        const themes = [...officialList, ...custom];
        const ids = args.layers.map((l) => {
          if (typeof l === 'string') return l;
          const id = (l.$extensions as Record<string, { id?: unknown }> | undefined)?.[
            'dev.themegraft'
          ]?.id;
          if (typeof id !== 'string')
            throw new ToolError('Every theme layer needs $extensions["dev.themegraft"].id.');
          return id;
        });
        const doc = createTheme(
          {
            id: args.id,
            name: args.name,
            extends: ids,
            ...(args.modes ? { modes: args.modes } : {}),
            tokens: args.tokens ?? {},
          },
          { themes },
        );
        const r = authorTheme(doc, { themes, fixContrast: args.fixContrast !== false });
        return authored(r, { standalone: true, outputPath: args.outputPath });
      },
    ),
  );

  server.registerTool(
    'get_tokens',
    {
      title: 'List the tokens of a theme',
      description:
        'Resolves a theme (extends and aliases included) and lists every token: path, $type, CSS variable and its value in each mode. Optional prefix filters by path, e.g. "color." .',
      inputSchema: {
        ...sourceShape,
        prefix: z.string().optional().describe('Only tokens whose path starts with this.'),
      },
      annotations: { readOnlyHint: true },
    },
    guard(async (args: Source & { prefix?: string | undefined }) => {
      const r = resolved(await loadTheme(args));
      return json({
        id: r.id,
        modes: r.modes,
        defaultMode: r.defaultMode,
        tokens: r.tokens
          .filter((t) => !args.prefix || t.path.startsWith(args.prefix))
          .map((t) => ({
            path: t.path,
            type: t.type,
            cssVar: cssVarName(t.path),
            values: t.values,
          })),
      });
    }),
  );

  server.registerTool(
    'compare_themes',
    {
      title: 'Compare two themes',
      description:
        'Token-by-token difference between theme a and theme b (each a theme JSON, an official id or a file under the root), after extends and aliases: added (only in b), removed (only in a), changed (path, mode, from, to) and the unchanged count. Also both contrast results.',
      inputSchema: { a: z.object(sourceShape), b: z.object(sourceShape) },
      annotations: { readOnlyHint: true },
    },
    guard(async (args: { a: Source; b: Source }) => {
      const a = resolved(await loadTheme(args.a, 'a.'));
      const b = resolved(await loadTheme(args.b, 'b.'));
      const failing = (t: typeof a) => checkContrast(t).filter((c) => !c.pass);
      return json({
        a: a.id,
        b: b.id,
        ...diffThemes(a, b),
        contrastFailures: { a: failing(a), b: failing(b) },
      });
    }),
  );

  server.registerTool(
    'check_contrast',
    {
      title: 'Check contrast',
      description: `Measures every contract pair in every mode (WCAG 2.2 contrast ratio) and says which pass. Deterministic; changes nothing (create_theme and update_tokens repair). Pairs:\n${contrastPairsText()}`,
      inputSchema: sourceShape,
      annotations: { readOnlyHint: true },
    },
    guard(async (args: Source) => {
      const checks = checkContrast(resolved(await loadTheme(args)));
      return json({ accessible: checks.every((c) => c.pass), checks });
    }),
  );

  server.registerTool(
    'extract_theme_from_url',
    {
      title: 'Generate a theme from a website',
      description:
        'Opens an http(s) page in headless Chromium, reads its computed styles and returns a contract-complete theme (light and dark, WCAG AA contrast) plus a report with the source and confidence of every value. Needs the server started with --allow-network; private and local addresses are refused unless --allow-private-network. Deterministic unless ai is true and the server has ANTHROPIC_API_KEY.',
      inputSchema: {
        url: z.string().url().describe('http:// or https:// page address.'),
        name: z.string().max(80).optional().describe('Theme name (default: the page title).'),
        dark: z
          .boolean()
          .optional()
          .describe('Also render with prefers-color-scheme: dark and use those colours.'),
        ai: z.boolean().optional().describe('Refine with AI vision if the server has a key.'),
        outputPath,
      },
      annotations: { readOnlyHint: false, openWorldHint: true },
    },
    guard(
      async (args: {
        url: string;
        name?: string | undefined;
        dark?: boolean | undefined;
        ai?: boolean | undefined;
        outputPath?: string | undefined;
      }) => {
        if (!options.allowNetwork) {
          throw new ToolError(
            'Reading web pages is disabled; start the server with --allow-network (ADR 0015).',
          );
        }
        const result = await extractFromUrl(args.url, {
          ...(args.name ? { name: args.name } : {}),
          dark: !!args.dark,
          ai: !!args.ai,
          blockPrivateNetwork: !options.allowPrivateNetwork,
          ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
        });
        return extraction(result, args.outputPath);
      },
    ),
  );

  server.registerTool(
    'extract_theme_from_image',
    {
      title: 'Generate a theme from an image',
      description:
        'Builds a contract-complete theme (light and dark, WCAG AA contrast) from a PNG or JPEG: a palette by median cut, roles by area, contrast and colourfulness; fonts, radii and spacing come from the base theme. Give either path (a file under the server root) or data (base64 or a data: URL). Returns the theme and a report.',
      inputSchema: {
        path: z.string().optional().describe('Image file, relative to the server root.'),
        data: z
          .string()
          .optional()
          .describe('Image bytes as base64, or a data:image/png;base64,… URL (max ~20 MB).'),
        name: z.string().max(80).optional().describe('Theme name (default "Extracted").'),
        ai: z.boolean().optional().describe('Refine with AI vision if the server has a key.'),
        outputPath,
      },
      annotations: { readOnlyHint: false },
    },
    guard(
      async (args: {
        path?: string | undefined;
        data?: string | undefined;
        name?: string | undefined;
        ai?: boolean | undefined;
        outputPath?: string | undefined;
      }) => {
        if ((args.path === undefined) === (args.data === undefined)) {
          throw new ToolError('Give exactly one of path or data.');
        }
        let input: string | Uint8Array;
        if (args.path !== undefined) input = await inside(args.path, false);
        else {
          const b64 = args.data!.replace(/^data:image\/[a-z+.-]+;base64,/i, '');
          if (b64.length > MAX_IMAGE_BASE64)
            throw new ToolError('Image data is larger than 20 MB.');
          if (!/^[A-Za-z0-9+/=\s]*$/.test(b64)) throw new ToolError('data is not base64.');
          input = Buffer.from(b64, 'base64');
        }
        const result = await extractFromImage(input, {
          ...(args.name ? { name: args.name } : {}),
          ai: !!args.ai,
        });
        return extraction(result, args.outputPath);
      },
    ),
  );

  for (const [id, theme] of Object.entries(OFFICIAL_THEMES)) {
    server.registerResource(
      `theme-${id}`,
      `themegraft://themes/${id}`,
      { title: theme.$extensions['dev.themegraft'].name, mimeType: 'application/json' },
      async (uri) => ({
        contents: [
          { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(theme, null, 2) },
        ],
      }),
    );
  }
  server.registerResource(
    'contract',
    'themegraft://contract',
    {
      title: 'ThemeGraft contract',
      description:
        'Required tokens and their $type, WCAG contrast pairs and supported contract versions.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              supportedContracts: SUPPORTED_CONTRACTS,
              requiredTokens: REQUIRED_TOKENS,
              requiredTokenTypes: REQUIRED_TOKEN_TYPES,
              contrastPairs: CONTRAST_PAIRS,
              cssVariables:
                'Each token path maps to --tg-<path with dashes>, e.g. color.primary -> --tg-color-primary.',
            },
            null,
            2,
          ),
        },
      ],
    }),
  );
  server.registerResource(
    'authoring-guide',
    'themegraft://authoring-guide',
    {
      title: 'How to write a ThemeGraft theme',
      description: 'The contract and the tool workflow for creating and editing themes.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: authoringGuide() }],
    }),
  );
  server.registerPrompt(
    'author_theme',
    {
      title: 'Create a ThemeGraft theme',
      description: 'Starts a theme from a brief, with the contract and the tool workflow.',
      argsSchema: {
        brief: z.string().max(2000).describe('What the theme should look and feel like.'),
        base: z.string().optional().describe('Official theme id to start from.'),
      },
    },
    ({ brief, base }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${authoringGuide()}\n## Task\n\nCreate a ThemeGraft theme with create_theme${
              base ? ` on top of "${base}"` : ' on top of the closest official theme (list_themes)'
            }, then iterate with update_tokens until ok, complete and accessible are all true. Tell me which contrast fixes the server made.\n\nBrief: ${brief}`,
          },
        },
      ],
    }),
  );
  server.registerResource(
    'schema',
    'themegraft://schema',
    { title: 'Theme JSON Schema', mimeType: 'application/schema+json' },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/schema+json',
          text: JSON.stringify(schema, null, 2),
        },
      ],
    }),
  );
  return server;
}
