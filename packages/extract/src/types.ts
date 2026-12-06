import type { ThemeDocument, ThemeIssue, ThemeMode } from '@themegraft/core';
import type { Rgb } from './color.js';

/** Colour roles of the contract (`color.<role>`). */
export const COLOR_ROLES = [
  'background',
  'foreground',
  'surface',
  'surfaceForeground',
  'muted',
  'mutedForeground',
  'border',
  'primary',
  'primaryForeground',
  'danger',
  'dangerForeground',
  'focusRing',
] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

/** A value read from the source, where it came from, and how sure the heuristic is (0–1). */
export interface Finding<T> {
  value: T;
  source: string;
  confidence: number;
}

/** One layer of a shadow, lengths in px. */
export interface ShadowLayer {
  color: Rgb;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
}

/**
 * What a source (page or image) told us, before gaps are filled. Every field is optional:
 * anything missing comes from the base theme or is derived.
 */
export interface Observations {
  /** Colours measured per mode. A mode with no entry is derived from the other. */
  colors: Partial<Record<ThemeMode, Partial<Record<ColorRole, Finding<Rgb>>>>>;
  /** The mode the source was shown in by default (a dark-first site gives `dark`). */
  defaultMode?: ThemeMode;
  fontFamily?: Partial<Record<'body' | 'heading' | 'mono', Finding<string[]>>>;
  /** px */
  fontSize?: Partial<Record<'sm' | 'md' | 'lg', Finding<number>>>;
  fontWeight?: Partial<Record<'regular' | 'bold', Finding<number>>>;
  lineHeight?: Finding<number>;
  /** px */
  radius?: Partial<Record<'sm' | 'md' | 'lg', Finding<number>>>;
  shadow?: Partial<Record<'sm' | 'md', Finding<ShadowLayer>>>;
  /** Base spacing unit in px; the scale is unit × [1, 2, 3, 4, 6, 8, 12, 16]. */
  spaceUnit?: Finding<number>;
}

/** Where one token value came from. `mode` is set for colour tokens. */
export interface TokenReport {
  path: string;
  mode?: ThemeMode;
  value: unknown;
  source: string;
  confidence: number;
}

/** A colour changed so a contract pair meets WCAG 2.2 AA. */
export interface ContrastAdjustment {
  mode: ThemeMode;
  token: string;
  against: string;
  from: string;
  to: string;
  ratioBefore: number;
  ratioAfter: number;
  min: number;
}

export interface AiReport {
  used: boolean;
  provider?: string;
  /** Why it was skipped or what it changed. */
  note: string;
}

export interface ExtractReport {
  source: { kind: 'url' | 'image'; ref: string };
  /** Modes measured from the source; the others were derived. */
  measuredModes: ThemeMode[];
  tokens: TokenReport[];
  contrastAdjustments: ContrastAdjustment[];
  ai: AiReport;
  /** Validation warnings from `@themegraft/core` (errors would have thrown). */
  warnings: ThemeIssue[];
  notes: string[];
}

export interface ExtractResult {
  theme: ThemeDocument;
  report: ExtractReport;
  /** PNG of the page as rendered (URL extraction only). */
  screenshot?: Uint8Array;
}

/** Options shared by every extractor. */
export interface BuildOptions {
  /** Theme name; the id is derived from it. Default `Extracted`. */
  name?: string;
  /** Theme id (`[a-z0-9-]`). Default: slug of `name`. */
  id?: string;
  /**
   * Theme that supplies everything the source does not show (fonts, spacing, motion…).
   * Default: the official `minimal` theme.
   */
  base?: ThemeDocument;
}
