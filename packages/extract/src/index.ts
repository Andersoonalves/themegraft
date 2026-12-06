// Node entry: reads URLs (Playwright) and image files. The heuristics themselves are
// browser-safe and also exported from `@themegraft/extract/palette`.
import { lookup } from 'node:dns/promises';
import { readFile, stat } from 'node:fs/promises';
import { BlockList, isIP } from 'node:net';
import {
  applyVisionHints,
  anthropicVisionProvider,
  parseVisionHints,
  type VisionImage,
  type VisionProvider,
} from './ai.js';
import { buildTheme, type SourceInfo } from './build.js';
import { deltaE } from './color.js';
import { imageObservations } from './image.js';
import { collectPageSample, observationsFromPage, type PageSample } from './page.js';
import type { AiReport, BuildOptions, ExtractResult, Observations } from './types.js';

export * from './palette.js';
export {
  anthropicVisionProvider,
  applyVisionHints,
  DEFAULT_ANTHROPIC_MODEL,
  parseVisionHints,
  VISION_PROMPT,
  type VisionHints,
  type VisionImage,
  type VisionProvider,
} from './ai.js';

/** An expected failure (bad input, unreachable page, missing browser) with a readable message. */
export class ExtractError extends Error {
  override name = 'ExtractError';
}

export interface AiOptions {
  /**
   * `true`: use the Anthropic provider when `ANTHROPIC_API_KEY` is set, else skip and say so.
   * A `VisionProvider`: use it. Default `false` (deterministic, no network besides the page).
   */
  ai?: boolean | VisionProvider;
}

export interface ImageOptions extends BuildOptions, AiOptions {
  /** Largest accepted file, bytes. Default 20 MB. */
  maxBytes?: number;
  /** Largest accepted image, megapixels. Default 40. */
  maxMegapixels?: number;
  /** Palette size before roles are assigned. Default 12. */
  colors?: number;
}

export interface UrlOptions extends BuildOptions, AiOptions {
  /** Also render with `prefers-color-scheme: dark` and use those colours if the page changes. */
  dark?: boolean;
  /** Navigation timeout, ms. Default 30 000. The whole extraction is capped at 3× this. */
  timeoutMs?: number;
  /** Default 1440 × 900 (desktop). */
  viewport?: { width: number; height: number };
  /** Elements sampled per role (buttons, cards…). Default 40. */
  maxElementsPerRole?: number;
  /** Largest accepted HTML document, bytes. Default 5 MB. */
  maxDocumentBytes?: number;
  /**
   * Refuse loopback, private, link-local and other non-public addresses, for the page and every
   * request it makes (SSRF guard). Default `false`: the CLI may read a local dev server on
   * purpose. The MCP server turns it on (ADR 0015).
   */
  blockPrivateNetwork?: boolean;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const starts = (b: Uint8Array, magic: number[]) => magic.every((v, i) => b[i] === v);

async function runAi(
  ai: AiOptions['ai'],
  image: VisionImage,
  obs: Observations,
): Promise<AiReport> {
  if (!ai) return { used: false, note: 'AI refinement not requested.' };
  const provider = ai === true ? anthropicVisionProvider() : ai;
  if (!provider) {
    return { used: false, note: 'AI refinement skipped: no ANTHROPIC_API_KEY is set.' };
  }
  try {
    const hints = parseVisionHints(await provider.describe(image, AbortSignal.timeout(90_000)));
    if (!hints)
      return {
        used: false,
        provider: provider.name,
        note: 'AI answer was not valid hints JSON; ignored.',
      };
    return applyVisionHints(obs, hints, provider.name);
  } catch (error) {
    // Never echo request details: they could include headers. The message alone is enough.
    const message =
      error instanceof Error ? error.message.split('\n')[0]!.slice(0, 200) : 'unknown error';
    return {
      used: false,
      provider: provider.name,
      note: `AI refinement failed and was skipped: ${message}`,
    };
  }
}

/** Decodes a PNG or JPEG to RGBA, refusing images over the limits before decoding. */
export async function decodeImage(
  bytes: Uint8Array,
  maxMegapixels = 40,
): Promise<{
  width: number;
  height: number;
  data: Uint8Array;
  mediaType: 'image/png' | 'image/jpeg';
}> {
  if (starts(bytes, PNG_MAGIC)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 24) throw new ExtractError('PNG file is truncated.');
    const [w, h] = [view.getUint32(16), view.getUint32(20)];
    if (w * h > maxMegapixels * 1e6)
      throw new ExtractError(`Image is ${w}×${h}; the limit is ${maxMegapixels} megapixels.`);
    const { PNG } = await import('pngjs');
    const png = PNG.sync.read(Buffer.from(bytes));
    return { width: png.width, height: png.height, data: png.data, mediaType: 'image/png' };
  }
  if (starts(bytes, JPEG_MAGIC)) {
    const jpeg = (await import('jpeg-js')).default;
    const img = jpeg.decode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      maxResolutionInMP: maxMegapixels,
      maxMemoryUsageInMB: 1024,
    });
    return { width: img.width, height: img.height, data: img.data, mediaType: 'image/jpeg' };
  }
  throw new ExtractError('Unsupported image format: use PNG or JPEG.');
}

/**
 * Builds a theme from an image (path or bytes): a palette by median cut, roles by luminance,
 * chroma and area, the rest from the base theme. Light and dark modes are both produced.
 */
export async function extractFromImage(
  input: string | Uint8Array,
  options: ImageOptions = {},
): Promise<ExtractResult> {
  const maxBytes = options.maxBytes ?? 20 * 1024 * 1024;
  let bytes: Uint8Array;
  if (typeof input === 'string') {
    const info = await stat(input).catch(() => {
      throw new ExtractError(`Cannot read image "${input}".`);
    });
    if (!info.isFile()) throw new ExtractError(`"${input}" is not a file.`);
    if (info.size > maxBytes)
      throw new ExtractError(`Image is ${info.size} bytes; the limit is ${maxBytes}.`);
    bytes = await readFile(input);
  } else {
    if (input.byteLength > maxBytes)
      throw new ExtractError(`Image is ${input.byteLength} bytes; the limit is ${maxBytes}.`);
    bytes = input;
  }
  const img = await decodeImage(bytes, options.maxMegapixels);
  const { obs, notes } = imageObservations(img.data, img.width, img.height, options.colors);
  const ai = await runAi(options.ai, { data: bytes, mediaType: img.mediaType }, obs);
  const ref = typeof input === 'string' ? input : '(buffer)';
  const source: SourceInfo = { kind: 'image', ref, notes };
  const { theme, report } = buildTheme(obs, source, options);
  return { theme, report: { ...report, ai } };
}

/** Accepts only absolute http(s) URLs. */
export function checkUrl(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ExtractError(`"${url}" is not a valid URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ExtractError(`Only http and https URLs are supported (got "${parsed.protocol}").`);
  }
  if (parsed.username || parsed.password)
    throw new ExtractError('URLs with credentials are not accepted.');
  return parsed;
}

// Addresses that are not on the public internet (IANA special-purpose registries).
const NON_PUBLIC = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  NON_PUBLIC.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 127],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  NON_PUBLIC.addSubnet(net, prefix, 'ipv6');

/** True for loopback, private, link-local, CGNAT, multicast and reserved addresses. */
export function isPrivateAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return NON_PUBLIC.check(mapped, 'ipv4');
  const family = isIP(ip);
  if (family === 0) return true;
  return NON_PUBLIC.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

/** Throws unless every address `hostname` resolves to is public. */
export async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [host]
    : await lookup(host, { all: true }).then(
        (list) => list.map((a) => a.address),
        () => {
          throw new ExtractError(`Cannot resolve "${host}".`);
        },
      );
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new ExtractError(
      `"${host}" is a private or local address; reading it is not allowed here.`,
    );
  }
}

/**
 * Opens the page in headless Chromium (Playwright), samples computed styles of representative
 * elements and maps them to the contract. With `dark`, renders again with
 * `prefers-color-scheme: dark` and keeps those colours when the page changes.
 */
export async function extractFromUrl(
  url: string,
  options: UrlOptions = {},
): Promise<ExtractResult> {
  const target = checkUrl(url);
  const timeout = options.timeoutMs ?? 30_000;
  const viewport = options.viewport ?? { width: 1440, height: 900 };
  const perRole = options.maxElementsPerRole ?? 40;
  const maxDoc = options.maxDocumentBytes ?? 5 * 1024 * 1024;
  const guard = options.blockPrivateNetwork;
  const checked = new Map<string, Promise<boolean>>();
  const isPublic = (host: string) => {
    if (!checked.has(host))
      checked.set(
        host,
        assertPublicHost(host).then(
          () => true,
          () => false,
        ),
      );
    return checked.get(host)!;
  };
  if (guard) await assertPublicHost(target.hostname);

  let chromium: typeof import('playwright').chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    throw new ExtractError('Reading a URL needs the "playwright" package (npm i playwright).');
  }
  const browser = await chromium.launch({ headless: true }).catch((error: unknown) => {
    const missing =
      error instanceof Error && /Executable doesn't exist|install/i.test(error.message);
    throw new ExtractError(
      missing
        ? 'Chromium for Playwright is not installed. Run: npx playwright install chromium'
        : `Could not start Chromium: ${error instanceof Error ? error.message.split('\n')[0] : error}`,
    );
  });

  const render = async (scheme: 'light' | 'dark', withScreenshot: boolean) => {
    const context = await browser.newContext({
      viewport,
      colorScheme: scheme,
      acceptDownloads: false,
      serviceWorkers: 'block',
    });
    try {
      const page = await context.newPage();
      // Only web requests; audio/video are never needed for styles.
      await page.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (
          !['http:', 'https:', 'data:', 'blob:'].includes(url.protocol) ||
          req.resourceType() === 'media' ||
          (guard && /^https?:$/.test(url.protocol) && !(await isPublic(url.hostname)))
        ) {
          return route.abort();
        }
        return route.continue();
      });
      page.on('download', (d) => void d.cancel());
      const response = await page
        .goto(target.href, { waitUntil: 'load', timeout })
        .catch((error: unknown) => {
          throw new ExtractError(
            `Could not load ${target.href}: ${error instanceof Error ? error.message.split('\n')[0] : error}`,
          );
        });
      if (!response) throw new ExtractError(`No response from ${target.href}.`);
      // Routes do not see redirect hops: check them now, before any page data is used.
      // shortcut: a hop to a private address has already been requested (blind); a proxy that
      // vets each connection would stop it earlier, if the MCP server ever runs exposed.
      if (guard) {
        let hop: ReturnType<typeof response.request> | null = response.request();
        for (; hop; hop = hop.redirectedFrom()) {
          if (!(await isPublic(new URL(hop.url()).hostname)))
            throw new ExtractError('The page redirected to a private or local address.');
        }
      }
      if (response.status() >= 400)
        throw new ExtractError(`${target.href} answered HTTP ${response.status()}.`);
      const length = Number(response.headers()['content-length'] ?? 0);
      if (length > maxDoc)
        throw new ExtractError(`The page is ${length} bytes; the limit is ${maxDoc}.`);
      if (!/^https?:$/.test(new URL(page.url()).protocol))
        throw new ExtractError('The page redirected away from http(s).');
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => undefined);
      const sample: PageSample = await page.evaluate(collectPageSample, perRole);
      const screenshot = withScreenshot ? await page.screenshot({ type: 'png' }) : undefined;
      return { sample, screenshot };
    } finally {
      await context.close();
    }
  };

  const work = async (): Promise<ExtractResult> => {
    const light = await render('light', true);
    const obs = observationsFromPage(light.sample);
    const notes: string[] = [];
    if (options.dark) {
      const dark = await render('dark', false);
      const darkObs = observationsFromPage(dark.sample);
      const lightBg = obs.colors[obs.defaultMode!]?.background?.value;
      const darkBg = darkObs.colors.dark?.background?.value;
      if (obs.defaultMode === 'light' && darkBg && lightBg && deltaE(lightBg, darkBg) > 10) {
        obs.colors.dark = darkObs.colors.dark!;
        notes.push(
          'The page has a dark variant (prefers-color-scheme: dark); dark colours were measured.',
        );
      } else if (obs.defaultMode === 'light') {
        notes.push('The page shows no separate dark variant; the dark mode was derived.');
      }
    }
    if (obs.defaultMode === 'dark')
      notes.push('The page is dark by default; the light mode was derived.');
    notes.push(
      `Sampled ${light.sample.elements.length} elements and ${light.sample.vars.length} CSS custom properties at ${viewport.width}×${viewport.height}.`,
    );
    const ai = await runAi(options.ai, { data: light.screenshot!, mediaType: 'image/png' }, obs);
    const date = new Date().toISOString().slice(0, 10);
    const { theme, report } = buildTheme(
      obs,
      {
        kind: 'url',
        ref: target.href,
        notes,
        description: `Extracted from ${target.origin}${target.pathname} on ${date} by @themegraft/extract.`,
      },
      {
        ...options,
        name: options.name ?? (light.sample.title.slice(0, 60).trim() || target.hostname),
      },
    );
    return { theme, report: { ...report, ai }, screenshot: light.screenshot! };
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new ExtractError(`Extraction took longer than ${(timeout * 3) / 1000}s.`)),
          timeout * 3,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
