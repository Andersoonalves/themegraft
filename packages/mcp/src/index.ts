// ThemeGraft MCP server (ADR 0010, 0015). Every tool is a thin wrapper over @themegraft/core and
// @themegraft/extract: no theme logic here, no LLM call unless a caller asks for `ai` and the
// server has a key.
import { realpath, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  compileCss,
  CONTRAST_PAIRS,
  REQUIRED_TOKENS,
  resolveTheme,
  SUPPORTED_CONTRACTS,
  validateTheme,
  type ThemeDocument,
} from '@themegraft/core';
import {
  ExtractError,
  extractFromImage,
  extractFromUrl,
  summarizeExtraction,
  type ExtractResult,
} from '@themegraft/extract';
import { z } from 'zod';
import ember from '../../../themes/ember.json' with { type: 'json' };
import enterprise from '../../../themes/enterprise.json' with { type: 'json' };
import grove from '../../../themes/grove.json' with { type: 'json' };
import midnight from '../../../themes/midnight.json' with { type: 'json' };
import minimal from '../../../themes/minimal.json' with { type: 'json' };
import prism from '../../../themes/prism.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };

// require, not `import … with { type: 'json' }`: the bundler drops the attribute on external imports.
const schema: unknown = createRequire(import.meta.url)('@themegraft/core/schema.json');

/** Official themes, bundled at build time. */
export const OFFICIAL_THEMES = Object.fromEntries(
  [minimal, enterprise, midnight, ember, prism, grove].map((t) => {
    const theme = t as unknown as ThemeDocument;
    return [theme.$extensions['dev.themegraft'].id, theme];
  }),
) as Record<string, ThemeDocument>;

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

/** Builds the server. Connect it to a transport (stdio in `cli.ts`, in-memory in tests). */
export function createServer(options: ServerOptions = {}): McpServer {
  const rootPromise = realpath(resolve(options.root ?? process.cwd()));
  const server = new McpServer(
    { name: 'themegraft', version: pkg.version },
    {
      instructions:
        "ThemeGraft themes are DTCG token files compiled to CSS variables (--tg-*). Use list_themes/get_theme to see official themes, validate_theme before build_css, and extract_theme_from_url / extract_theme_from_image to start a theme from a website or a picture. Extracted themes are a starting point: review the report (source and confidence of each value). Copying another organisation's identity can infringe its rights.",
    },
  );

  /** Resolves `p` inside the root, following symlinks; refuses anything that escapes it. */
  async function inside(p: string, forWrite: boolean): Promise<string> {
    const root = await rootPromise;
    const target = resolve(root, p);
    // For a new file, the existing parent decides; an existing file must resolve inside too.
    const real = await realpath(target).catch(async () => {
      if (!forWrite) throw new ToolError(`Cannot read "${p}".`);
      const parent = await realpath(dirname(target)).catch(() => {
        throw new ToolError(`Folder of "${p}" does not exist.`);
      });
      return resolve(parent, relative(dirname(target), target));
    });
    const rel = relative(root, real);
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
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
      description: 'Required tokens, WCAG contrast pairs and supported contract versions.',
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
