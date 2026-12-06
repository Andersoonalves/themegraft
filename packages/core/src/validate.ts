import { analyzeTheme, type ResolveOptions } from './resolve.js';
import type { ThemeDocument, ValidationResult } from './types.js';

export interface ValidateOptions extends ResolveOptions {
  /** Treat missing required tokens (contract level 1) as errors instead of warnings. */
  strict?: boolean;
}

/**
 * Checks a theme: metadata, token types and values, aliases, cycles, `extends`, modes and the
 * contract's required tokens. Never throws; issues come back with a code, a path and a message.
 */
export function validateTheme(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const { errors, warnings } = analyzeTheme(input, options);
  return errors.length === 0
    ? { ok: true, theme: input as ThemeDocument, warnings }
    : { ok: false, errors, warnings };
}
