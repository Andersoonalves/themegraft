// Page heuristics: `collectPageSample` runs inside the page; `observationsFromPage` maps the
// sample to contract roles. Both are browser-safe and free of Node APIs.
import {
  chroma,
  composite,
  contrastRatio,
  deltaE,
  isDark,
  parseColor,
  WHITE,
  type Rgb,
} from './color.js';
import { cleanFontStack } from './build.js';
import type { ColorRole, Finding, Observations, ShadowLayer } from './types.js';

export type ElementRole =
  | 'body'
  | 'block'
  | 'heading'
  | 'text'
  | 'link'
  | 'button'
  | 'input'
  | 'surface'
  | 'nav'
  | 'badge'
  | 'danger'
  | 'code'
  | 'divider';

/** Computed style of one element. Colours are `#rrggbbaa`, already normalised by the browser. */
export interface ElementSample {
  role: ElementRole;
  tag: string;
  /** Text colour. */
  color: string;
  /** Opaque colour behind the element (own background over its ancestors'). */
  background: string;
  /** The element's own background, if not transparent. */
  ownBackground: string | null;
  border: string | null;
  borderWidth: number;
  radius: number;
  shadow: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  /** px, or `null` for `normal`. */
  lineHeight: number | null;
  padding: [number, number, number, number];
  gap: number | null;
  width: number;
  height: number;
  /** Characters of the element's own text (not its children's). */
  textLength: number;
}

export interface PageSample {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  /** Whether the page was rendered with `prefers-color-scheme: dark`. */
  prefersDark: boolean;
  /** Custom properties declared on `:root`/`html`/`body`, with their colour if they are one. */
  vars: { name: string; value: string; color: string | null }[];
  elements: ElementSample[];
}

/**
 * Collects computed styles of representative elements. Runs in the page (passed to
 * `page.evaluate`), so it must stay self-contained: no imports, no outer variables.
 */
export function collectPageSample(maxPerRole: number): PageSample {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const cache = new Map<string, string | null>();
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  // Any CSS colour (oklch, color-mix, named…) to #rrggbbaa via a 1×1 canvas.
  const norm = (value: string): string | null => {
    const v = value.trim();
    if (!v || v === 'transparent' || v === 'none') return null;
    if (cache.has(v)) return cache.get(v)!;
    let out: string | null = null;
    if (CSS.supports('color', v)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      out = d[3] === 0 ? null : `#${hex(d[0]!)}${hex(d[1]!)}${hex(d[2]!)}${hex(d[3]!)}`;
    }
    cache.set(v, out);
    return out;
  };
  const parse = (h: string) => [1, 3, 5, 7].map((i) => parseInt(h.slice(i, i + 2), 16));
  const over = (top: string, bottom: string) => {
    const t = parse(top);
    const b = parse(bottom);
    const a = t[3]! / 255;
    return `#${[0, 1, 2].map((i) => hex(Math.round(t[i]! * a + b[i]! * (1 - a)))).join('')}ff`;
  };
  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const rootScheme = getComputedStyle(document.documentElement).colorScheme;
  // Chrome paints a dark canvas only when the page opts into a dark colour scheme.
  const canvasColor =
    rootScheme.includes('dark') && (prefersDark || !rootScheme.includes('light'))
      ? '#121212ff'
      : '#ffffffff';

  const effectiveBackground = (el: Element): string => {
    const layers: string[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const c = norm(getComputedStyle(e).backgroundColor);
      if (!c) continue;
      layers.push(c);
      if (c.endsWith('ff')) break;
    }
    return layers.reduceRight((acc, c) => over(c, acc), canvasColor);
  };

  const selectors: Record<ElementRole, string> = {
    body: 'body',
    block: 'div, main, section, header, footer, article, aside',
    heading: 'h1, h2, h3, h4',
    text: 'p, li, td, span, small, label, figcaption, dd, dt, blockquote',
    link: 'a[href]',
    button:
      'button, [role="button"], input[type="submit"], input[type="button"], a[class*="btn" i], a[class*="button" i]',
    input:
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea, select',
    surface:
      '[class*="card" i], article, aside, [class*="panel" i], [class*="surface" i], [class*="tile" i], dialog[open]',
    nav: 'nav, header',
    badge: '[class*="badge" i], [class*="tag" i], [class*="chip" i], [class*="pill" i]',
    danger:
      '[class*="danger" i], [class*="error" i], [class*="destructive" i], [role="alert"], [aria-invalid="true"]',
    code: 'code, pre, kbd, samp',
    divider: 'hr',
  };
  const vw = innerWidth;
  const vh = innerHeight;
  const elements: ElementSample[] = [];
  for (const [role, selector] of Object.entries(selectors) as [ElementRole, string][]) {
    let count = 0;
    for (const el of document.querySelectorAll(selector)) {
      if (count >= maxPerRole) break;
      const s = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1 || s.visibility === 'hidden' || s.display === 'none')
        continue;
      if (Number(s.opacity) === 0) continue;
      const ownBackground = norm(s.backgroundColor);
      if (role === 'block' && (!ownBackground || rect.width * rect.height < vw * vh * 0.25))
        continue;
      let textLength = 0;
      for (const n of el.childNodes)
        if (n.nodeType === 3) textLength += n.textContent!.trim().length;
      if (role === 'text' && textLength === 0) continue;
      const borderWidth = parseFloat(s.borderTopWidth) || 0;
      const radiusRaw = s.borderTopLeftRadius;
      const radius = radiusRaw.endsWith('%')
        ? (parseFloat(radiusRaw) / 100) * Math.min(rect.width, rect.height)
        : parseFloat(radiusRaw) || 0;
      const background = effectiveBackground(el);
      const color = norm(s.color) ?? '#000000ff';
      const lineHeight = parseFloat(s.lineHeight);
      const gap = parseFloat(s.rowGap);
      elements.push({
        role,
        tag: el.tagName.toLowerCase(),
        color: color.endsWith('ff') ? color : over(color, background),
        background,
        ownBackground,
        border: borderWidth > 0 && s.borderTopStyle !== 'none' ? norm(s.borderTopColor) : null,
        borderWidth,
        radius,
        shadow: s.boxShadow,
        fontFamily: s.fontFamily,
        fontSize: parseFloat(s.fontSize) || 16,
        fontWeight: parseFloat(s.fontWeight) || 400,
        lineHeight: Number.isNaN(lineHeight) ? null : lineHeight,
        padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(
          (p) => parseFloat(p) || 0,
        ) as [number, number, number, number],
        gap: Number.isNaN(gap) ? null : gap,
        width: rect.width,
        height: rect.height,
        textLength,
      });
      count++;
    }
  }

  const names = new Set<string>();
  const readRules = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && /(^|,)\s*(:root|html|body)\b/.test(rule.selectorText)) {
        for (const prop of rule.style) if (prop.startsWith('--')) names.add(prop);
      } else if ('cssRules' in rule) readRules((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      readRules(sheet.cssRules);
    } catch {
      // Cross-origin stylesheet: its rules are not readable.
    }
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const vars = [...names].slice(0, 400).map((name) => {
    const value = rootStyle.getPropertyValue(name).trim().slice(0, 200);
    return {
      name,
      value,
      color: /^(#|rgb|hsl|hwb|lab|lch|oklab|oklch|color)/i.test(value) ? norm(value) : null,
    };
  });

  return {
    url: location.href,
    title: document.title.slice(0, 200),
    viewport: { width: vw, height: vh },
    prefersDark,
    vars,
    elements,
  };
}

// ---------------------------------------------------------------- mapping (Node or browser)

interface Weighted {
  color: Rgb;
  weight: number;
  count: number;
}

const rgb = (hex: string, over: Rgb = WHITE): Rgb => {
  const c = parseColor(hex) ?? WHITE;
  return (c.a ?? 1) < 1 ? composite(c, over) : { ...c, a: 1 };
};

/** Groups colours closer than ΔE 2, summing weights; heaviest first. */
function group(entries: { color: Rgb; weight: number }[]): Weighted[] {
  const out: Weighted[] = [];
  for (const e of entries) {
    const near = out.find((o) => deltaE(o.color, e.color) < 2);
    if (near) {
      near.weight += e.weight;
      near.count++;
    } else out.push({ color: e.color, weight: e.weight, count: 1 });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

const mostCommon = (values: number[]): number | undefined => {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
};

const VAR_HINTS: Partial<Record<ColorRole, RegExp>> = {
  primary:
    /^--(?:[a-z0-9]+-)*(?:primary|brand|accent)(?:-(?:color|colou?r|base|default|500|600))?$/i,
  danger:
    /^--(?:[a-z0-9]+-)*(?:danger|error|destructive)(?:-(?:color|colou?r|base|default|500|600))?$/i,
  focusRing: /^--(?:[a-z0-9]+-)*(?:ring|focus|focus-ring)(?:-(?:color|colou?r))?$/i,
};

/** Splits a computed `box-shadow` into layers (outer only), lengths in px. */
export function parseBoxShadow(value: string): ShadowLayer[] {
  if (!value || value === 'none') return [];
  const layers = value.split(/,(?![^(]*\))/).map((l) => l.trim());
  const out: ShadowLayer[] = [];
  for (const layer of layers) {
    if (/\binset\b/.test(layer)) continue;
    const colorText = /(rgba?\([^)]*\)|#[0-9a-f]{3,8}\b)/i.exec(layer)?.[1];
    const color = colorText ? parseColor(colorText) : undefined;
    const nums = layer
      .replace(colorText ?? '', '')
      .trim()
      .split(/\s+/)
      .map((n) => parseFloat(n))
      .filter((n) => !Number.isNaN(n));
    if (!color || nums.length < 2) continue;
    const [offsetX = 0, offsetY = 0, blur = 0, spread = 0] = nums;
    if ((color.a ?? 1) === 0) continue;
    out.push({ color, offsetX, offsetY, blur, spread });
  }
  return out;
}

/** Maps a page sample to contract roles. Every finding says which elements it came from. */
export function observationsFromPage(sample: PageSample): Observations {
  const els = sample.elements;
  const of = (...roles: ElementRole[]) => els.filter((e) => roles.includes(e.role));
  const found: Partial<Record<ColorRole, Finding<Rgb>>> = {};
  const set = (role: ColorRole, value: Rgb, source: string, confidence: number) => {
    found[role] = { value, source, confidence: Number(confidence.toFixed(2)) };
  };
  const hint = (role: ColorRole) => {
    const re = VAR_HINTS[role]!;
    const v = sample.vars.find((x) => x.color && re.test(x.name));
    return v ? { color: rgb(v.color!), name: v.name } : undefined;
  };

  // Background: a block covering half the viewport wins over <body>.
  const body = of('body')[0];
  const vpArea = sample.viewport.width * sample.viewport.height;
  const block = of('block')
    .filter((b) => b.width * b.height >= vpArea * 0.5 && b.ownBackground?.endsWith('ff'))
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const bgHex = block?.ownBackground ?? body?.background ?? '#ffffffff';
  const background = rgb(bgHex);
  set(
    'background',
    background,
    block
      ? `background of a <${block.tag}> covering most of the page`
      : body?.ownBackground
        ? 'background of <body>'
        : 'page canvas (no background set)',
    block || body?.ownBackground ? 0.9 : 0.7,
  );
  // Same tone as the page (cards included): text there is body text.
  const onPage = (e: ElementSample) => contrastRatio(rgb(e.background), background) < 1.35;

  // Text colours on the page background, weighted by text length.
  const texts = group(
    of('text', 'body', 'link')
      .filter((e) => e.role !== 'link' && onPage(e))
      .map((e) => ({ color: rgb(e.color, background), weight: Math.max(1, e.textLength) })),
  );
  const totalText = texts.reduce((s, t) => s + t.weight, 0);
  const fg = texts.find((t) => contrastRatio(t.color, background) >= 3);
  if (fg) {
    set(
      'foreground',
      fg.color,
      `most used text colour (${fg.count} colour samples)`,
      0.6 + 0.3 * (fg.weight / totalText),
    );
    const fgContrast = contrastRatio(fg.color, background);
    const secondary = texts.find((t) => {
      const c = contrastRatio(t.color, background);
      return (
        t !== fg &&
        chroma(t.color) < 0.06 &&
        c >= 2.5 &&
        c < fgContrast * 0.85 &&
        t.weight >= totalText * 0.05
      );
    });
    if (secondary) set('mutedForeground', secondary.color, 'secondary text colour', 0.6);
  }

  // Primary: the dominant button fill; a coloured one wins unless it is rare.
  const buttons = of('button').filter(
    (b) =>
      b.ownBackground &&
      parseInt(b.ownBackground.slice(7, 9), 16) >= 128 &&
      deltaE(rgb(b.ownBackground, background), background) > 8,
  );
  const fills = group(
    buttons.map((b) => ({ color: rgb(b.ownBackground!, background), weight: b.width * b.height })),
  );
  const top = fills[0];
  const colored = fills.find((f) => chroma(f.color) >= 0.06);
  const primaryFill = colored && top && colored.weight >= top.weight * 0.4 ? colored : top;
  const primaryHint = hint('primary');
  const links = group(
    of('link')
      .filter(onPage)
      .map((l) => ({ color: rgb(l.color, background), weight: 1 })),
  ).filter((l) => chroma(l.color) >= 0.06);
  if (primaryFill) {
    set('primary', primaryFill.color, `background of ${primaryFill.count} button(s)`, 0.85);
    const labels = group(
      buttons
        .filter((b) => deltaE(rgb(b.ownBackground!, background), primaryFill.color) < 2)
        .map((b) => ({ color: rgb(b.color, primaryFill.color), weight: 1 })),
    );
    if (labels[0])
      set('primaryForeground', labels[0].color, 'text colour of the primary button(s)', 0.85);
  } else if (primaryHint) {
    set('primary', primaryHint.color, `CSS variable ${primaryHint.name}`, 0.75);
  } else if (links[0]) {
    set('primary', links[0].color, `link colour (${links[0].count} link(s))`, 0.7);
  } else {
    const any = group(
      els.flatMap((e) =>
        [e.color, e.ownBackground]
          .filter((c): c is string => !!c)
          .map((c) => ({ color: rgb(c, background), weight: 1 })),
      ),
    )
      .filter((c) => chroma(c.color) >= 0.08)
      .sort((a, b) => chroma(b.color) - chroma(a.color))[0];
    if (any) set('primary', any.color, 'most colourful colour on the page', 0.4);
  }

  // Surfaces: card-like fills; else cards that share the page background.
  const surfaces = of('surface').filter(
    (s) => s.ownBackground && parseInt(s.ownBackground.slice(7, 9), 16) >= 128,
  );
  const surfaceFills = group(
    surfaces.map((s) => ({ color: rgb(s.ownBackground!, background), weight: s.width * s.height })),
  );
  const surface = surfaceFills.find(
    (f) => deltaE(f.color, background) >= 1.5 && deltaE(f.color, background) < 30,
  );
  if (surface) {
    set('surface', surface.color, `background of ${surface.count} card/panel element(s)`, 0.75);
    const inside = group(
      of('surface', 'text', 'heading')
        .filter((e) => deltaE(rgb(e.background), surface.color) < 2)
        .map((e) => ({ color: rgb(e.color, surface.color), weight: Math.max(1, e.textLength) })),
    ).find((t) => contrastRatio(t.color, surface.color) >= 3);
    if (inside) set('surfaceForeground', inside.color, 'text colour inside cards', 0.7);
  } else if (of('surface').some((s) => s.border || s.shadow !== 'none')) {
    set('surface', background, 'cards use the page background (bordered or shadowed)', 0.5);
  }

  // Muted: a neutral fill on badges, inputs or code, close to the background.
  const mutedFill = group(
    of('badge', 'input', 'code')
      .filter((e) => e.ownBackground && parseInt(e.ownBackground.slice(7, 9), 16) >= 128)
      .map((e) => ({ color: rgb(e.ownBackground!, background), weight: 1 })),
  ).find(
    (f) =>
      chroma(f.color) < 0.06 &&
      deltaE(f.color, background) >= 1.5 &&
      deltaE(f.color, background) < 20 &&
      !(found.surface && deltaE(f.color, found.surface.value) < 1.5),
  );
  if (mutedFill)
    set(
      'muted',
      mutedFill.color,
      `neutral fill of ${mutedFill.count} badge/input/code element(s)`,
      0.55,
    );

  // Border: the most common visible border on inputs, cards and dividers.
  const borders = group(
    of('input', 'surface', 'divider', 'nav', 'badge')
      .filter((e) => e.border && e.borderWidth >= 1 && parseInt(e.border.slice(7, 9), 16) > 0)
      .map((e) => ({ color: rgb(e.border!, rgb(e.background)), weight: 1 })),
  ).filter((b) => deltaE(b.color, background) >= 1);
  if (borders[0])
    set(
      'border',
      borders[0].color,
      `border of ${borders[0].count} input/card/divider element(s)`,
      0.75,
    );

  // Danger: elements named danger/error; else a CSS variable.
  const dangerEls = of('danger');
  const dangerFill = group(
    dangerEls
      .filter((e) => e.ownBackground && parseInt(e.ownBackground.slice(7, 9), 16) >= 128)
      .map((e) => ({ color: rgb(e.ownBackground!, background), weight: 1 })),
  ).find((f) => chroma(f.color) >= 0.1);
  const dangerText = group(
    dangerEls.map((e) => ({ color: rgb(e.color, rgb(e.background)), weight: 1 })),
  ).find((f) => chroma(f.color) >= 0.1);
  const dangerHint = hint('danger');
  if (dangerFill) {
    set('danger', dangerFill.color, 'background of danger/error element(s)', 0.8);
    const label = dangerEls.find(
      (e) => deltaE(rgb(e.ownBackground ?? '#0000'), dangerFill.color) < 2,
    );
    if (label)
      set(
        'dangerForeground',
        rgb(label.color, dangerFill.color),
        'text colour of danger element(s)',
        0.8,
      );
  } else if (dangerText) {
    set('danger', dangerText.color, 'text colour of danger/error element(s)', 0.7);
  } else if (dangerHint) {
    set('danger', dangerHint.color, `CSS variable ${dangerHint.name}`, 0.65);
  }
  const ringHint = hint('focusRing');
  if (ringHint) set('focusRing', ringHint.color, `CSS variable ${ringHint.name}`, 0.6);

  const mode = isDark(background) ? 'dark' : 'light';
  const obs: Observations = { colors: { [mode]: found }, defaultMode: mode };

  // Typography.
  const headings = of('heading');
  const code = of('code')[0];
  obs.fontFamily = {};
  const fam = (
    e: ElementSample | undefined,
    k: 'body' | 'heading' | 'mono',
    why: string,
    c: number,
  ) => {
    const stack = e && cleanFontStack(e.fontFamily);
    if (stack) obs.fontFamily![k] = { value: stack, source: why, confidence: c };
  };
  fam(body, 'body', 'font-family of <body>', 0.95);
  fam(headings[0], 'heading', `font-family of <${headings[0]?.tag}>`, 0.9);
  fam(code, 'mono', `font-family of <${code?.tag}>`, 0.9);

  const textEls = of('text', 'body').filter((e) => e.textLength > 0 || e.role === 'body');
  const weightedSizes = textEls.flatMap((e) =>
    Array<number>(Math.min(50, Math.max(1, Math.round(e.textLength / 20)))).fill(
      Math.round(e.fontSize),
    ),
  );
  const md = mostCommon(weightedSizes) ?? body?.fontSize;
  obs.fontSize = {};
  if (md) {
    obs.fontSize.md = { value: md, source: 'most used text size', confidence: 0.8 };
    const sm = mostCommon(weightedSizes.filter((s) => s < md * 0.95 && s >= 10));
    if (sm) obs.fontSize.sm = { value: sm, source: 'most used smaller text size', confidence: 0.6 };
    const lg = headings
      .map((h) => Math.round(h.fontSize))
      .filter((s) => s > md * 1.05)
      .sort((a, b) => a - b)[0];
    if (lg) obs.fontSize.lg = { value: lg, source: 'smallest heading size', confidence: 0.5 };
  }
  obs.fontWeight = {};
  if (body)
    obs.fontWeight.regular = {
      value: body.fontWeight,
      source: 'font-weight of <body>',
      confidence: 0.9,
    };
  const heavy = Math.max(0, ...headings.map((h) => h.fontWeight));
  if (heavy >= 500)
    obs.fontWeight.bold = { value: heavy, source: 'heaviest heading weight', confidence: 0.7 };
  const ratios = textEls
    .filter((e) => e.lineHeight && e.fontSize)
    .map((e) => Math.round((e.lineHeight! / e.fontSize) * 20) / 20)
    .filter((r) => r >= 1 && r <= 2.5);
  const lh = mostCommon(ratios);
  if (lh) obs.lineHeight = { value: lh, source: 'most used text line-height', confidence: 0.8 };

  // Shape.
  const controls = of('button', 'input');
  const pills = controls.filter((e) => e.radius >= e.height / 2 - 0.5).length;
  const cardRadii = of('surface')
    .map((e) => Math.round(e.radius))
    .filter((r) => r > 0);
  const cardR = mostCommon(cardRadii);
  obs.radius = {};
  if (controls.length && pills > controls.length / 2) {
    obs.radius.sm = { value: 9999, source: 'pill-shaped buttons/inputs', confidence: 0.6 };
  } else {
    const sm = mostCommon(controls.map((e) => Math.round(e.radius)));
    if (sm !== undefined)
      obs.radius.sm = { value: sm, source: 'most common button/input radius', confidence: 0.8 };
  }
  const smR = obs.radius.sm && obs.radius.sm.value < 9999 ? obs.radius.sm.value : undefined;
  if (cardR !== undefined)
    obs.radius.md = { value: cardR, source: 'most common card radius', confidence: 0.7 };
  else if (smR !== undefined)
    obs.radius.md = { value: smR * 2, source: 'twice the control radius', confidence: 0.3 };
  if (obs.radius.md) {
    const lgR = Math.max(...cardRadii, 0);
    obs.radius.lg =
      lgR > obs.radius.md.value
        ? { value: lgR, source: 'largest card radius', confidence: 0.5 }
        : {
            value: Math.round(obs.radius.md.value * 1.5),
            source: '1.5 × the card radius',
            confidence: 0.3,
          };
  }

  const shadows = of('surface', 'button', 'nav', 'input')
    .flatMap((e) => parseBoxShadow(e.shadow).slice(0, 1))
    .sort((a, b) => a.blur - b.blur);
  if (shadows.length) {
    const small = shadows[0]!;
    const big = shadows.at(-1)!;
    obs.shadow = {
      md: {
        value: big,
        source: `largest element shadow (${shadows.length} found)`,
        confidence: 0.6,
      },
    };
    if (big.blur > small.blur)
      obs.shadow.sm = { value: small, source: 'smallest element shadow', confidence: 0.6 };
  }

  // Spacing unit: 4 px unless most paddings and gaps follow a 6 or 5 px grid instead.
  const spacings = of('button', 'surface', 'input', 'badge', 'nav')
    .flatMap((e) => [...e.padding, e.gap ?? 0])
    .map((v) => Math.round(v))
    .filter((v) => v > 0 && v <= 96);
  if (spacings.length >= 4) {
    const fit = (u: number) => spacings.filter((v) => v % u === 0).length / spacings.length;
    const unit = [4, 6, 5].find((u) => fit(u) >= 0.6) ?? 4;
    obs.spaceUnit = {
      value: unit,
      source: `${Math.round(fit(unit) * 100)}% of paddings/gaps are multiples of ${unit}px`,
      confidence: Number((fit(unit) * 0.6).toFixed(2)),
    };
  }

  return obs;
}
