import { z } from 'zod';
import { EXTENSION_KEY, THEME_ID_PATTERN, TOKEN_TYPES } from './constants.js';
import type { TokenType } from './types.js';

/** `{path.to.token}` (DTCG alias). */
export const ALIAS_PATTERN = /^\{([^{}]+)\}$/;

const alias = z.string().regex(ALIAS_PATTERN);
// Strings end up inside CSS declarations: forbid what could close or escape them, and an
// unclosed quote or a comment opener, which would swallow the rest of the stylesheet.
const safeString = z
  .string()
  .regex(/^(?:[^;{}<>\\\r\n"'/]|\/(?!\*)|"[^;{}<>\\\r\n"]*"|'[^;{}<>\\\r\n']*')*$/);
const unit = z.number().min(0).max(1);

const hex = z.string().regex(/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);
const color = z.union([
  hex,
  z.object({
    colorSpace: z.literal('srgb'),
    components: z.tuple([unit, unit, unit]),
    alpha: unit.optional(),
    hex: hex.optional(),
  }),
]);

const dimension = z.union([
  z.string().regex(/^-?(?:\d+|\d*\.\d+)(?:px|rem)$/),
  z.object({ value: z.number(), unit: z.enum(['px', 'rem']) }),
]);

export const FONT_WEIGHT_NAMES = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
} as const;

const duration = z.union([
  z.string().regex(/^(?:\d+|\d*\.\d+)(?:ms|s)$/),
  z.object({ value: z.number().min(0), unit: z.enum(['ms', 's']) }),
]);

const shadowLayer = z.object({
  color: z.union([alias, color]),
  offsetX: z.union([alias, dimension]),
  offsetY: z.union([alias, dimension]),
  blur: z.union([alias, dimension]),
  spread: z.union([alias, dimension]),
  inset: z.boolean().optional(),
});

/** Value schema per supported `$type` (an alias is checked separately). */
export const valueSchemas: Record<TokenType, z.ZodType> = {
  color,
  dimension,
  fontFamily: z.union([safeString.min(1), z.array(safeString.min(1)).min(1)]),
  fontWeight: z.union([
    z.number().int().min(1).max(1000),
    z.enum(Object.keys(FONT_WEIGHT_NAMES) as [string, ...string[]]),
  ]),
  duration,
  cubicBezier: z
    .tuple([unit, z.number(), unit, z.number()])
    .describe('[x1, y1, x2, y2] with x1 and x2 between 0 and 1'),
  number: z.number(),
  shadow: z.union([shadowLayer, z.array(shadowLayer).min(1)]),
  string: safeString,
};

/** Human hint shown when a value does not match its type. */
export const VALUE_HINTS: Record<TokenType, string> = {
  color: 'a hex color like "#1a2b3c" or { "colorSpace": "srgb", "components": [r, g, b] }',
  dimension: 'a px/rem length like "16px", "1.5rem" or { "value": 16, "unit": "px" }',
  fontFamily:
    'a font name or a non-empty array of font names (no ; { } < > backslash, unclosed quote or /*)',
  fontWeight: 'a number from 1 to 1000 or a DTCG weight name such as "bold"',
  duration: 'a time like "150ms", "0.2s" or { "value": 150, "unit": "ms" }',
  cubicBezier: 'an array [x1, y1, x2, y2] with x1 and x2 between 0 and 1',
  number: 'a number',
  shadow: 'a shadow { color, offsetX, offsetY, blur, spread, inset? } or an array of them',
  string: 'a string without ; { } < > backslash, line breaks, unclosed quotes or /*',
};

/** Root `$extensions["dev.themegraft"]`. Modes and contract are checked with their own codes. */
export const themeMetaSchema = z.object({
  contract: z.string(),
  id: z.string().regex(THEME_ID_PATTERN),
  name: z.string().min(1),
  version: z
    .string()
    .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/, 'Expected a semver version'),
  modes: z.array(z.string()).min(1),
  defaultMode: z.string().optional(),
  extends: z.array(z.string().regex(THEME_ID_PATTERN)).optional(),
  license: z.string().optional(),
  author: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const tokenSchema = z.object({
  $value: z.unknown(),
  $type: z.enum(TOKEN_TYPES).optional(),
  $description: z.string().optional(),
  $deprecated: z.union([z.boolean(), z.string()]).optional(),
  $extensions: z.record(z.string(), z.unknown()).optional(),
});

const groupSchema: z.ZodType = z.lazy(() =>
  z
    .object({
      $type: z.enum(TOKEN_TYPES).optional(),
      $description: z.string().optional(),
      $extensions: z.record(z.string(), z.unknown()).optional(),
    })
    .catchall(z.union([tokenSchema, groupSchema])),
);

/** Shape of a whole theme file, used to emit `schema.json` for editors and other tools. */
export const themeDocumentSchema = z
  .object({
    $schema: z.string().optional(),
    $description: z.string().optional(),
    $extensions: z.looseObject({ [EXTENSION_KEY]: themeMetaSchema }),
  })
  .catchall(z.union([tokenSchema, groupSchema]));

/** JSON Schema (draft 2020-12) of a theme file. Values per `$type` are checked by `validateTheme`. */
export function themeJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(themeDocumentSchema, { unrepresentable: 'any' }),
    title: 'ThemeGraft theme (contract 0.1)',
  };
}
