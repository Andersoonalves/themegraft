// Optional vision refinement. Off unless asked for; skipped (and said so) without a key.
// The answer is untrusted input: it is schema-checked and only fills low-confidence gaps.
import { z } from 'zod';
import { parseColor, type Rgb } from './color.js';
import { cleanFontStack } from './build.js';
import type { AiReport, ColorRole, Observations } from './types.js';

/** What a vision model may suggest. Every field is optional. */
export interface VisionHints {
  fonts?: { body?: string[]; heading?: string[]; mono?: string[] };
  /** px */
  radius?: { sm?: number; md?: number; lg?: number };
  shadow?: 'none' | 'subtle' | 'strong';
  colors?: Partial<Record<'background' | 'foreground' | 'surface' | 'primary' | 'danger', string>>;
  /** A few words on the visual style; reported, never used as a token. */
  style?: string;
}

export interface VisionImage {
  data: Uint8Array;
  mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
}

/** A pluggable vision model. `describe` returns raw hints; the caller validates them. */
export interface VisionProvider {
  name: string;
  describe(image: VisionImage, signal?: AbortSignal): Promise<unknown>;
}

export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5';

export const VISION_PROMPT = `You are looking at a screenshot of a web page or a design image.
Describe its visual design as JSON only, no prose, with this shape (omit what you cannot see):
{"fonts":{"body":["Family","fallback"],"heading":["..."],"mono":["..."]},
 "radius":{"sm":4,"md":8,"lg":12},
 "shadow":"none"|"subtle"|"strong",
 "colors":{"background":"#rrggbb","foreground":"#rrggbb","surface":"#rrggbb","primary":"#rrggbb","danger":"#rrggbb"},
 "style":"three to six words"}
Radii are in CSS pixels. Name real font families only when you recognise them with confidence.`;

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const stack = z.array(z.string().max(64)).min(1).max(6);
const radius = z.number().min(0).max(64);
const hintsSchema = z.object({
  fonts: z.object({ body: stack, heading: stack, mono: stack }).partial().optional(),
  radius: z.object({ sm: radius, md: radius, lg: radius }).partial().optional(),
  shadow: z.enum(['none', 'subtle', 'strong']).optional(),
  colors: z
    .object({
      background: hexColor,
      foreground: hexColor,
      surface: hexColor,
      primary: hexColor,
      danger: hexColor,
    })
    .partial()
    .optional(),
  style: z.string().max(80).optional(),
});

/** Accepts a hints object or a model reply holding one (first `{…}` block). */
export function parseVisionHints(raw: unknown): VisionHints | undefined {
  let value = raw;
  if (typeof raw === 'string') {
    const json = /\{[\s\S]*\}/.exec(raw)?.[0];
    if (!json) return undefined;
    try {
      value = JSON.parse(json);
    } catch {
      return undefined;
    }
  }
  const parsed = hintsSchema.safeParse(value);
  return parsed.success ? (parsed.data as VisionHints) : undefined;
}

/**
 * Vision provider on the Anthropic Messages API, via the official SDK (an optional peer
 * dependency). Returns `undefined` when no API key is configured. The key is read from
 * `apiKey` or `ANTHROPIC_API_KEY` and is never logged or put in the report.
 */
export function anthropicVisionProvider(
  options: { apiKey?: string; model?: string; timeoutMs?: number } = {},
): VisionProvider | undefined {
  const apiKey = options.apiKey ?? process.env['ANTHROPIC_API_KEY'];
  if (!apiKey) return undefined;
  const model = options.model ?? process.env['THEMEGRAFT_AI_MODEL'] ?? DEFAULT_ANTHROPIC_MODEL;
  return {
    name: `anthropic:${model}`,
    async describe(image, signal) {
      let Anthropic: typeof import('@anthropic-ai/sdk').default;
      try {
        Anthropic = (await import('@anthropic-ai/sdk')).default;
      } catch {
        throw new Error(
          'AI refinement needs the optional package "@anthropic-ai/sdk" (npm i @anthropic-ai/sdk).',
        );
      }
      const client = new Anthropic({ apiKey, timeout: options.timeoutMs ?? 60_000, maxRetries: 1 });
      const reply = await client.messages.create(
        {
          model,
          max_tokens: 1024,
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: image.mediaType,
                    data: Buffer.from(image.data).toString('base64'),
                  },
                },
                { type: 'text', text: VISION_PROMPT },
              ],
            },
          ],
        },
        signal ? { signal } : {},
      );
      return reply.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    },
  };
}

const SHADOWS = {
  subtle: { sm: [1, 2, 0.06], md: [4, 12, 0.1] },
  strong: { sm: [2, 4, 0.15], md: [8, 24, 0.25] },
} as const;

/**
 * Lets hints fill what the source measured weakly: fonts, radii and shadows below 0.6
 * confidence, colours below 0.5. Returns the report entry; mutates `obs`.
 */
export function applyVisionHints(
  obs: Observations,
  hints: VisionHints,
  provider: string,
): AiReport {
  const source = `AI vision (${provider})`;
  const changed: string[] = [];
  const weak = (f: { confidence: number } | undefined, below = 0.6) => !f || f.confidence < below;
  for (const k of ['body', 'heading', 'mono'] as const) {
    const s = hints.fonts?.[k] && cleanFontStack(hints.fonts[k]!);
    if (s && weak(obs.fontFamily?.[k])) {
      (obs.fontFamily ??= {})[k] = { value: s, source, confidence: 0.5 };
      changed.push(`font.family.${k}`);
    }
  }
  for (const k of ['sm', 'md', 'lg'] as const) {
    const r = hints.radius?.[k];
    if (r !== undefined && weak(obs.radius?.[k])) {
      (obs.radius ??= {})[k] = { value: r, source, confidence: 0.5 };
      changed.push(`radius.${k}`);
    }
  }
  if (hints.shadow && hints.shadow !== 'none') {
    for (const k of ['sm', 'md'] as const) {
      if (!weak(obs.shadow?.[k])) continue;
      const [y, blur, a] = SHADOWS[hints.shadow][k];
      (obs.shadow ??= {})[k] = {
        value: { color: { r: 0, g: 0, b: 0, a }, offsetX: 0, offsetY: y, blur, spread: 0 },
        source: `${source}: "${hints.shadow}" shadows`,
        confidence: 0.4,
      };
      changed.push(`shadow.${k}`);
    }
  }
  const mode = obs.defaultMode ?? 'light';
  const colors = (obs.colors[mode] ??= {});
  for (const [role, hex] of Object.entries(hints.colors ?? {}) as [ColorRole, string][]) {
    const c: Rgb | undefined = parseColor(hex);
    if (c && weak(colors[role], 0.5)) {
      colors[role] = { value: c, source, confidence: 0.45 };
      changed.push(`color.${role}`);
    }
  }
  const style = hints.style ? ` Style: "${hints.style}".` : '';
  return {
    used: true,
    provider,
    note: changed.length
      ? `Filled ${changed.join(', ')}.${style}`
      : `No weak value to replace; nothing changed.${style}`,
  };
}
