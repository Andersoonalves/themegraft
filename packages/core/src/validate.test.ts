import { describe, expect, it } from 'vitest';
import { REQUIRED_TOKENS } from './constants.js';
import { OFFICIAL_THEME_IDS, loadOfficialTheme, makeTheme } from './test-fixtures.js';
import type { IssueCode, ValidationResult } from './types.js';
import { validateTheme } from './validate.js';

const codes = (r: ValidationResult) => (r.ok ? [] : r.errors.map((e) => e.code));
const firstError = (r: ValidationResult) => {
  if (r.ok) throw new Error('expected the theme to be invalid');
  return r.errors[0]!;
};

describe('validateTheme', () => {
  it.each(OFFICIAL_THEME_IDS)('accepts the official theme %s in strict mode', (id) => {
    const result = validateTheme(loadOfficialTheme(id), { strict: true });
    expect(result).toMatchObject({ ok: true, warnings: [] });
  });

  it('accepts a small valid theme and warns about missing required tokens', () => {
    const result = validateTheme(
      makeTheme({ color: { brand: { $type: 'color', $value: '#3366ff' } } }),
    );
    expect(result.ok).toBe(true);
    expect(result.warnings).toHaveLength(REQUIRED_TOKENS.length);
    expect(result.warnings[0]).toEqual({
      code: 'MISSING_REQUIRED_TOKEN',
      path: 'color.background',
      message: 'Required token "color.background" is missing (contract 0.1, level 1).',
    });
  });

  it('turns missing required tokens into errors with strict', () => {
    const result = validateTheme(makeTheme(), { strict: true });
    expect(codes(result)).toContain('MISSING_REQUIRED_TOKEN');
  });

  it('rejects a non-object input', () => {
    expect(firstError(validateTheme('nope'))).toMatchObject({ code: 'INVALID_VALUE', path: '' });
  });

  const cases: [IssueCode, unknown, Partial<{ path: string; message: string }>][] = [
    [
      'INVALID_TYPE',
      makeTheme({ color: { x: { $type: 'gradient', $value: [] } } }),
      { path: 'color.x', message: expect.stringContaining('Unsupported $type "gradient"') },
    ],
    [
      'INVALID_VALUE',
      makeTheme({ color: { x: { $type: 'color', $value: 'blue-ish' } } }),
      {
        path: 'color.x',
        message: expect.stringMatching(/^Invalid color: expected a hex color .* got "blue-ish"\.$/),
      },
    ],
    [
      'UNRESOLVED_REFERENCE',
      makeTheme({ color: { x: { $type: 'color', $value: '{color.missing}' } } }),
      { path: 'color.x', message: 'Reference "{color.missing}" does not match any token.' },
    ],
    [
      'CIRCULAR_REFERENCE',
      makeTheme({
        color: {
          $type: 'color',
          a: { $value: '{color.b}' },
          b: { $value: '{color.a}' },
        },
      }),
      { message: 'Circular reference: color.a → color.b → color.a.' },
    ],
    [
      'MISSING_EXTENSION',
      { color: { x: { $type: 'color', $value: '#fff' } } },
      { path: '$extensions.dev.themegraft' },
    ],
    [
      'UNSUPPORTED_CONTRACT',
      makeTheme({}, { contract: '9.0' }),
      { path: '$extensions.dev.themegraft.contract', message: expect.stringContaining('"9.0"') },
    ],
    [
      'UNKNOWN_MODE',
      makeTheme({
        color: {
          x: {
            $type: 'color',
            $value: '#fff',
            $extensions: { 'dev.themegraft': { mode: { sepia: '#eee' } } },
          },
        },
      }),
      { path: 'color.x.$extensions.dev.themegraft.mode.sepia' },
    ],
  ];

  it.each(cases)('reports %s with a path and a readable message', (code, theme, expected) => {
    const error = firstError(validateTheme(theme));
    expect(error).toMatchObject({ code, ...expected });
    expect(error.message.length).toBeGreaterThan(10);
  });

  it('reports a missing required metadata field by name', () => {
    const theme = makeTheme();
    delete (theme.$extensions as { 'dev.themegraft': Record<string, unknown> })['dev.themegraft']
      .id;
    expect(firstError(validateTheme(theme))).toEqual({
      code: 'MISSING_EXTENSION',
      path: '$extensions.dev.themegraft.id',
      message: 'Missing required field "id".',
    });
  });

  it('rejects an invalid theme id, unknown declared modes and a bad defaultMode', () => {
    const result = validateTheme(
      makeTheme({}, { id: 'My Theme', modes: ['light', 'sepia'], defaultMode: 'dark' }),
    );
    expect(codes(result)).toEqual(['INVALID_VALUE', 'UNKNOWN_MODE', 'UNKNOWN_MODE']);
  });

  it('rejects strings that could break out of a CSS declaration', () => {
    const result = validateTheme(
      makeTheme({ x: { $type: 'string', $value: 'a; } body { display: none' } }),
    );
    expect(codes(result)).toEqual(['INVALID_VALUE']);
  });

  // An open quote or comment would swallow the rest of the generated stylesheet.
  it.each([
    ['string', 'a"b'],
    ['string', "it's"],
    ['string', 'a /* b'],
    ['fontFamily', 'Inter, "Open'],
    ['fontFamily', ['Inter', 'x/*']],
  ])('rejects a %s with an open quote or a comment: %j', (type, value) => {
    expect(codes(validateTheme(makeTheme({ x: { $type: type, $value: value } })))).toEqual([
      'INVALID_VALUE',
    ]);
  });

  it('accepts quoted names in a written font stack', () => {
    const theme = makeTheme({
      x: { $type: 'fontFamily', $value: '"Open Sans", \'Noto Sans\', sans-serif' },
    });
    expect(validateTheme(theme).ok).toBe(true);
  });

  it('rejects two token paths that would compile to the same CSS variable', () => {
    const result = validateTheme(
      makeTheme({
        color: {
          $type: 'color',
          primaryForeground: { $value: '#fff' },
          primary: { foreground: { $value: '#000' } },
        },
      }),
    );
    expect(firstError(result)).toMatchObject({
      code: 'INVALID_VALUE',
      path: 'color.primary.foreground',
      message:
        'Tokens "color.primaryForeground" and "color.primary.foreground" both compile to --tg-color-primary-foreground; rename one of them.',
    });
  });

  it('rejects an alias to a token of another type', () => {
    const result = validateTheme(
      makeTheme({
        color: { a: { $type: 'color', $value: '#fff' } },
        radius: { r: { $type: 'dimension', $value: '{color.a}' } },
      }),
    );
    expect(firstError(result)).toMatchObject({
      code: 'INVALID_TYPE',
      path: 'radius.r',
      message: 'A dimension cannot reference "{color.a}", which is a color.',
    });
  });

  it('rejects a token without any type', () => {
    expect(firstError(validateTheme(makeTheme({ x: { $value: 3 } })))).toMatchObject({
      code: 'INVALID_TYPE',
      path: 'x',
    });
  });

  it('warns about deprecated tokens', () => {
    const result = validateTheme(
      makeTheme({ x: { $type: 'number', $value: 1, $deprecated: 'Use y.' } }),
    );
    expect(result.warnings).toContainEqual({
      code: 'DEPRECATED_TOKEN',
      path: 'x',
      message: 'Token is deprecated: Use y..',
    });
  });

  it('accepts every supported type in its DTCG object form', () => {
    const result = validateTheme(
      makeTheme({
        c: { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 0.5 } },
        d: { $type: 'dimension', $value: { value: 1.5, unit: 'rem' } },
        f: { $type: 'fontFamily', $value: ['Inter', 'sans-serif'] },
        w: { $type: 'fontWeight', $value: 'semi-bold' },
        t: { $type: 'duration', $value: { value: 150, unit: 'ms' } },
        e: { $type: 'cubicBezier', $value: [0.4, 0, 0.2, 1] },
        n: { $type: 'number', $value: 1.5 },
        s: {
          $type: 'shadow',
          $value: [
            {
              color: '{c}',
              offsetX: '0px',
              offsetY: '1px',
              blur: '2px',
              spread: '{d}',
              inset: true,
            },
          ],
        },
      }),
    );
    expect(result.ok).toBe(true);
  });
});
