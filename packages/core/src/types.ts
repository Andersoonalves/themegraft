import type { THEME_MODES, TOKEN_TYPES } from './constants.js';

/** A mode a theme can declare. */
export type ThemeMode = (typeof THEME_MODES)[number];

/** What a user can choose at runtime: a mode, or follow the system preference. */
export type ModePreference = ThemeMode | 'system';

/** DTCG `$type` values supported in v0.1. */
export type TokenType = (typeof TOKEN_TYPES)[number];

/** Root `$extensions["dev.themegraft"]` of a theme. */
export interface ThemeMeta {
  contract: string;
  id: string;
  name: string;
  version: string;
  modes: ThemeMode[];
  defaultMode?: ThemeMode;
  extends?: string[];
  license?: string;
  author?: string;
  description?: string;
  tags?: string[];
}

/** A theme file: DTCG tokens plus ThemeGraft metadata. Only valid after `validateTheme`. */
export interface ThemeDocument {
  $schema?: string;
  $description?: string;
  $extensions: { 'dev.themegraft': ThemeMeta; [key: string]: unknown };
  [group: string]: unknown;
}

export type IssueCode =
  | 'INVALID_TYPE'
  | 'INVALID_VALUE'
  | 'UNRESOLVED_REFERENCE'
  | 'CIRCULAR_REFERENCE'
  | 'MISSING_EXTENSION'
  | 'UNSUPPORTED_CONTRACT'
  | 'MISSING_REQUIRED_TOKEN'
  | 'UNKNOWN_MODE'
  | 'DEPRECATED_TOKEN';

/** One validation finding. `path` is a dot path into the theme (`color.primary`). */
export interface ThemeIssue {
  code: IssueCode;
  path: string;
  message: string;
}

export type ValidationResult =
  | { ok: true; theme: ThemeDocument; warnings: ThemeIssue[] }
  | { ok: false; errors: ThemeIssue[]; warnings: ThemeIssue[] };

/**
 * Overrides applied on top of a theme (ADR 0011). Keys are token paths. A value replaces the
 * token in every mode; `{ light?, dark? }` replaces it only in the given modes.
 */
export type TokenOverrides = Record<string, unknown>;

/** A token after composition and alias resolution: one concrete value per declared mode. */
export interface ResolvedToken {
  path: string;
  type: TokenType;
  values: Partial<Record<ThemeMode, unknown>>;
  description?: string;
  deprecated?: boolean | string;
}

/** Output of `resolveTheme`: the documented intermediate shape other outputs can build on. */
export interface ResolvedTheme {
  id: string;
  meta: ThemeMeta;
  modes: ThemeMode[];
  defaultMode: ThemeMode;
  /** In source order, bases first. */
  tokens: ResolvedToken[];
}
