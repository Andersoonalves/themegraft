// Palette by binned median cut + k-means: deterministic, no dependency, fast on a downsampled image.
import { deltaE, type Rgb } from './color.js';

/** One colour of a palette. `share` is the fraction of sampled pixels; `edgeShare` the fraction of the image border. */
export interface Swatch {
  color: Rgb;
  share: number;
  edgeShare: number;
}

export interface QuantizeOptions {
  /** Most colours to return. Default 12. */
  colors?: number;
  /** Swatches closer than this (OKLab ΔE × 100) are merged. Default 3. */
  mergeDistance?: number;
  /** Longest side sampled; bigger images are read with a stride. Default 256. */
  maxSide?: number;
}

interface Bin {
  r: number;
  g: number;
  b: number;
  count: number;
  edge: number;
}

/**
 * Builds a palette from RGBA pixels (`width × height × 4` bytes, as `ImageData.data` or a PNG
 * decoder gives). Transparent pixels are ignored. Pixels are first binned (5 bits per channel),
 * so flat UI colours stay exact; median cut then splits the bins and a few k-means passes
 * refine the result. Swatches come sorted by share, largest first.
 */
export function quantize(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: QuantizeOptions = {},
): Swatch[] {
  const { colors = 12, mergeDistance = 3, maxSide = 256 } = options;
  if (rgba.length < width * height * 4)
    throw new Error('Pixel buffer is smaller than width × height × 4.');
  const step = Math.max(1, Math.ceil(Math.max(width, height) / maxSide));
  const bins = new Map<number, Bin>();
  let total = 0;
  let edges = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3]! < 128) continue;
      const [r, g, b] = [rgba[i]!, rgba[i + 1]!, rgba[i + 2]!];
      const edge = x < step || y < step || x >= width - step || y >= height - step ? 1 : 0;
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      const bin = bins.get(key) ?? { r: 0, g: 0, b: 0, count: 0, edge: 0 };
      bin.r += r;
      bin.g += g;
      bin.b += b;
      bin.count++;
      bin.edge += edge;
      bins.set(key, bin);
      total++;
      edges += edge;
    }
  }
  if (total === 0) return [];
  const points = [...bins.values()].map((p) => ({
    ...p,
    r: p.r / p.count,
    g: p.g / p.count,
    b: p.b / p.count,
  }));

  // Median cut on bins, weighted by pixel count.
  let boxes: Bin[][] = [points];
  while (boxes.length < colors) {
    let best = -1;
    let bestScore = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      const score = Math.max(range(box, 'r'), range(box, 'g'), range(box, 'b')) * weight(box);
      if (score > bestScore) [best, bestScore] = [i, score];
    });
    if (best < 0) break;
    const box = boxes[best]!;
    const key = (['r', 'g', 'b'] as const).reduce((a, k) =>
      range(box, k) > range(box, a) ? k : a,
    );
    box.sort((p, q) => p[key] - q[key]);
    const half = weight(box) / 2;
    let acc = 0;
    let cut = 1;
    for (; cut < box.length - 1; cut++) {
      acc += box[cut - 1]!.count;
      if (acc >= half) break;
    }
    boxes = [...boxes.slice(0, best), box.slice(0, cut), box.slice(cut), ...boxes.slice(best + 1)];
  }

  // k-means refinement: move each bin to its nearest centre, a few times.
  let centres = boxes.map(mean);
  for (let pass = 0; pass < 6; pass++) {
    const groups: Bin[][] = centres.map(() => []);
    for (const p of points) {
      let k = 0;
      let d = Infinity;
      centres.forEach((c, i) => {
        const dist = (c.r - p.r) ** 2 + (c.g - p.g) ** 2 + (c.b - p.b) ** 2;
        if (dist < d) [k, d] = [i, dist];
      });
      groups[k]!.push(p);
    }
    boxes = groups.filter((g) => g.length > 0);
    centres = boxes.map(mean);
  }

  const swatches: Swatch[] = boxes.map((box, i) => ({
    color: {
      r: Math.round(centres[i]!.r),
      g: Math.round(centres[i]!.g),
      b: Math.round(centres[i]!.b),
      a: 1,
    },
    share: weight(box) / total,
    edgeShare: edges ? box.reduce((s, p) => s + p.edge, 0) / edges : 0,
  }));
  return mergeSwatches(swatches, mergeDistance);
}

/** Merges swatches closer than `distance`, keeping the larger one's colour; sorted by share. */
export function mergeSwatches(swatches: Swatch[], distance: number): Swatch[] {
  const out: Swatch[] = [];
  for (const s of [...swatches].sort((a, b) => b.share - a.share)) {
    const near = out.find((o) => deltaE(o.color, s.color) < distance);
    if (near) {
      near.share += s.share;
      near.edgeShare += s.edgeShare;
    } else out.push({ ...s, color: { ...s.color } });
  }
  return out.sort((a, b) => b.share - a.share);
}

const weight = (box: Bin[]) => box.reduce((s, p) => s + p.count, 0);

function mean(box: Bin[]) {
  const w = weight(box);
  return {
    r: box.reduce((s, p) => s + p.r * p.count, 0) / w,
    g: box.reduce((s, p) => s + p.g * p.count, 0) / w,
    b: box.reduce((s, p) => s + p.b * p.count, 0) / w,
  };
}

function range(box: Bin[], k: 'r' | 'g' | 'b') {
  let lo = 255;
  let hi = 0;
  for (const p of box) {
    if (p[k] < lo) lo = p[k];
    if (p[k] > hi) hi = p[k];
  }
  return hi - lo;
}
