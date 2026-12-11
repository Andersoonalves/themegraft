// Small sRGB / OKLab colour toolkit: parsing, WCAG contrast, perceptual distance, lightness moves.
// Browser-safe: no Node or DOM API.

/** An sRGB colour, channels 0–255, alpha 0–1. */
export interface Rgb {
  r: number;
  g: number;
  b: number;
  a?: number;
}

interface Oklch {
  l: number;
  c: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const byte = (v: number) => Math.round(clamp(v, 0, 255));

/**
 * Parses `#rgb[a]`, `#rrggbb[aa]`, `rgb()`/`rgba()` (comma or space syntax). Returns `undefined`
 * for anything else (named colours, `oklch()`…): callers normalise those in the browser first.
 */
export function parseColor(input: string): Rgb | undefined {
  const s = input.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? n(6) / 255 : 1 };
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(s)?.[1];
  if (!fn) return undefined;
  const parts = fn.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return undefined;
  const num = (p: string, max: number) =>
    p.endsWith('%') ? (parseFloat(p) / 100) * max : parseFloat(p);
  const [r, g, b] = parts.slice(0, 3).map((p) => num(p, 255));
  const a = parts[3] === undefined ? 1 : num(parts[3], 1);
  if ([r, g, b, a].some((v) => v === undefined || Number.isNaN(v))) return undefined;
  return { r: byte(r!), g: byte(g!), b: byte(b!), a: clamp(a, 0, 1) };
}

/** `#rrggbb`, or `#rrggbbaa` when alpha is below 1. */
export function toHex(c: Rgb): string {
  const h = (v: number) => byte(v).toString(16).padStart(2, '0');
  const a = c.a ?? 1;
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${a < 1 ? h(a * 255) : ''}`;
}

/** Colour of `top` drawn over an opaque `bottom`. */
export function composite(top: Rgb, bottom: Rgb): Rgb {
  const a = top.a ?? 1;
  return {
    r: top.r * a + bottom.r * (1 - a),
    g: top.g * a + bottom.g * (1 - a),
    b: top.b * a + bottom.b * (1 - a),
    a: 1,
  };
}

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** WCAG 2.2 relative luminance (0 black – 1 white). */
export function luminance(c: Rgb): number {
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/** WCAG 2.2 contrast ratio, 1–21. Both colours are taken as opaque. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function toOklab(c: Rgb) {
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    A: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    B: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function fromOklabLinear(L: number, A: number, B: number): [number, number, number] {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function toOklch(c: Rgb): Oklch {
  const { L, A, B } = toOklab(c);
  const h = (Math.atan2(B, A) * 180) / Math.PI;
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h };
}

/** OKLCH to sRGB; chroma is reduced until the colour fits the sRGB gamut. */
export function fromOklch({ l, c, h }: Oklch): Rgb {
  const L = clamp(l, 0, 1);
  const rad = (h * Math.PI) / 180;
  for (let chroma = c; ; chroma *= 0.95) {
    const rgb = fromOklabLinear(L, chroma * Math.cos(rad), chroma * Math.sin(rad));
    if (chroma < 1e-4 || rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4)) {
      const [r, g, b] = rgb.map((v) => byte(gam(clamp(v, 0, 1))));
      return { r: r!, g: g!, b: b!, a: 1 };
    }
  }
}

/** Perceptual distance (OKLab ΔE × 100): under ~2 is hard to see, over ~10 is clearly different. */
export function deltaE(a: Rgb, b: Rgb): number {
  const x = toOklab(a);
  const y = toOklab(b);
  return Math.hypot(x.L - y.L, x.A - y.A, x.B - y.B) * 100;
}

/** Kinds of colour-vision deficiency `simulateCvd` models (full dichromacy). */
export type CvdKind = 'protan' | 'deutan' | 'tritan';

// Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear sRGB.
const CVD_MATRIX: Record<CvdKind, readonly number[]> = {
  protan: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  deutan: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  tritan: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
};

/** How a person with the given colour-vision deficiency (dichromacy) sees `c`. */
export function simulateCvd(c: Rgb, kind: CvdKind): Rgb {
  const m = CVD_MATRIX[kind];
  const [r, g, b] = [lin(c.r), lin(c.g), lin(c.b)];
  const out = [0, 3, 6].map((i) =>
    byte(gam(clamp(m[i]! * r + m[i + 1]! * g + m[i + 2]! * b, 0, 1))),
  );
  return { r: out[0]!, g: out[1]!, b: out[2]!, a: 1 };
}

/** Linear mix in sRGB: `t` 0 gives `a`, 1 gives `b`. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return {
    r: byte(a.r + (b.r - a.r) * t),
    g: byte(a.g + (b.g - a.g) * t),
    b: byte(a.b + (b.b - a.b) * t),
    a: 1,
  };
}

/** Same hue, new OKLCH lightness and (optionally capped) chroma. */
export function withLightness(c: Rgb, l: number, maxChroma = Infinity): Rgb {
  const o = toOklch(c);
  return fromOklch({ l, c: Math.min(o.c, maxChroma), h: o.h });
}

/** OKLCH chroma: about 0 for greys, 0.1+ for clearly coloured. */
export const chroma = (c: Rgb) => toOklch(c).c;

/** True for a dark colour (better read with light text). */
export const isDark = (c: Rgb) => contrastRatio(c, WHITE) > contrastRatio(c, BLACK);

export const WHITE: Rgb = { r: 255, g: 255, b: 255, a: 1 };
export const BLACK: Rgb = { r: 0, g: 0, b: 0, a: 1 };

/** White or a near-black of the same hue, whichever reads better on `bg`. */
export function readableOn(bg: Rgb): Rgb {
  const dark = withLightness(bg, 0.2, 0.03);
  return contrastRatio(WHITE, bg) >= contrastRatio(dark, bg) ? WHITE : dark;
}

/** Moves `fg` in OKLCH lightness until it reaches `min` contrast on `bg`. */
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

/** Pure white or black, whichever reads better on `bg` (always at least 4.58:1). */
export const bestText = (bg: Rgb): Rgb =>
  contrastRatio(WHITE, bg) >= contrastRatio(BLACK, bg) ? WHITE : BLACK;

/** Moves `fg` until it reads on `bg`; pure black or white when lightness alone cannot. */
export function ensureContrast(fg: Rgb, bg: Rgb, min: number): Rgb {
  const next = pushContrast(fg, bg, min);
  return contrastRatio(next, bg) >= min ? next : bestText(bg);
}

/**
 * A filled colour and its text at `min` contrast (default WCAG AA). Keeps `c` when white or a
 * deep ink of the same hue already reads on it; otherwise moves its lightness the shortest way
 * that makes one of them read.
 */
export function solidPair(c: Rgb, min = 4.5): [fill: Rgb, text: Rgb] {
  const ink = withLightness(c, 0.2, 0.04);
  const { l } = toOklch(c);
  let best: [Rgb, Rgb, number] | undefined;
  for (const [text, dir] of [
    [WHITE, -1],
    [ink, 1],
  ] as const) {
    for (let step = 0; step <= 200; step++) {
      const next = l + dir * step * 0.005;
      if (next < 0 || next > 1) break;
      const fill = step === 0 ? c : withLightness(c, next);
      if (contrastRatio(text, fill) >= min + 0.02) {
        if (!best || step < best[2]) best = [fill, text, step];
        break;
      }
    }
  }
  return best ? [best[0], best[1]] : [c, bestText(c)];
}
