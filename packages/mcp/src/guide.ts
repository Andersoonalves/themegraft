// What an assistant must know to write a ThemeGraft theme, generated from the contract constants
// and the Minimal theme (for each type's example value), so it cannot drift from the code.
import {
  CHART_MIN_CONTRAST,
  CHART_SIZE,
  CONTRAST_PAIRS,
  DERIVED_COLORS,
  VISION_ROLES,
  VISION_VARIANTS,
  DERIVED_TOKENS,
  REQUIRED_TOKENS,
  TEXT_TRANSFORMS,
  resolveTheme,
  SUPPORTED_CONTRACTS,
  type ResolvedToken,
} from '@themegraft/core';
import { OFFICIAL_THEMES } from '@themegraft/core/themes';

const minimal = new Map(resolveTheme(OFFICIAL_THEMES['minimal']).tokens.map((t) => [t.path, t]));

/** `$type` of each required token, from the Minimal theme. */
export const REQUIRED_TOKEN_TYPES = Object.fromEntries(
  REQUIRED_TOKENS.map((p) => [p, minimal.get(p)!.type]),
) as Record<(typeof REQUIRED_TOKENS)[number], ResolvedToken['type']>;

/** One line per type: the required paths and an example value. */
export function requiredTokensText(): string {
  const byType = new Map<string, string[]>();
  for (const [path, type] of Object.entries(REQUIRED_TOKEN_TYPES)) {
    byType.set(type, [...(byType.get(type) ?? []), path]);
  }
  return [...byType]
    .map(
      ([type, paths]) =>
        `- ${type} (e.g. ${JSON.stringify(minimal.get(paths[0]!)!.values.light)}): ${paths.join(', ')}`,
    )
    .join('\n');
}

/** One line per group of optional personality tokens (ADR 0020), with type and default. */
export function personalityTokensText(): string {
  const groups = new Map<string, string[]>();
  for (const d of DERIVED_TOKENS) {
    const group = d.path.split('.')[0]!;
    groups.set(group, [
      ...(groups.get(group) ?? []),
      `${d.path} (${d.type}, default ${typeof d.value === 'object' ? 'none' : JSON.stringify(d.value)})`,
    ]);
  }
  return [
    ...[...groups].map(([group, items]) => `- ${group}: ${items.join(', ')}`),
    computedColorsText(),
  ].join('\n');
}

const VISION_GROUPS = Object.keys(VISION_VARIANTS).map((v) => `color.${v}.`);

/** The computed colour roles (ADR 0021, 0024): set them to replace the computed value. */
export function computedColorsText(): string {
  const roles = DERIVED_COLORS.filter(
    (d) => !d.path.startsWith('color.chart.') && !VISION_GROUPS.some((g) => d.path.startsWith(g)),
  )
    .map((d) => `${d.path} (default ${d.rule})`)
    .join(', ');
  const vision = Object.entries(VISION_VARIANTS)
    .map(([v, { kinds }]) => `color.${v}.* (${kinds.join('/')})`)
    .join(' and ');
  return [
    `- computed colours (ADR 0021): ${roles}`,
    `- chart colours (ADR 0024): color.chart.1 … color.chart.${CHART_SIZE}, categorical, computed from color.primary at ${CHART_MIN_CONTRAST}:1 on color.surface with distinct neighbours`,
    `- colour-vision variants (ADR 0024, swapped in by the "vision" axis): ${vision}, each with ${VISION_ROLES.join(', ')}; status fills re-hued and at AA with their text, charts reordered`,
  ].join('\n');
}

export const contrastPairsText = () =>
  CONTRAST_PAIRS.map((p) => `- ${p.foreground} on ${p.background}: at least ${p.min}:1`).join('\n');

/** The authoring guide served as `themegraft://authoring-guide` and by the `author_theme` prompt. */
export function authoringGuide(): string {
  return `# Writing a ThemeGraft theme

ThemeGraft themes are DTCG JSON compiled to CSS variables. Each token path maps to a variable: \`color.primary\` becomes \`--tg-color-primary\`. Apps read only those variables, so a theme that passes the contract drops into any ThemeGraft app.

## Use the tools, not hand-written JSON

1. Pick a base: \`list_themes\`, then \`create_theme\` with \`extends: ["<id>"]\` and only the tokens you change.
2. Token maps are flat, keyed by dot path. A value is a literal (\`"#1d4ed8"\`), an alias (\`"{color.brand.600}"\`), per mode (\`{ "light": "#1d4ed8", "dark": "#93c5fd" }\`) or a full token (\`{ "$type": "color", "$value": "#1d4ed8" }\`). In \`update_tokens\`, \`null\` removes a token the theme defines.
3. Read the answer: \`ok\` (no errors, it compiles), \`complete\` (every required token present), \`accessible\` (every contrast pair passes WCAG 2.2 AA in every mode) and \`fixes\`. The server moves a failing foreground's lightness until it passes; backgrounds you chose stay as given. Pass \`fixContrast: false\` to only report.
4. Iterate with \`update_tokens\`; inspect with \`get_tokens\`, \`check_contrast\` and \`compare_themes\`; layer several themes with \`compose_theme\`.
5. \`standalone: true\` returns a file with no \`extends\` and no aliases. \`build_css\` compiles to CSS. \`outputPath\` writes a file when the server runs with --allow-write.

## Theme file

- Metadata in \`$extensions["dev.themegraft"]\`: \`contract\` (${SUPPORTED_CONTRACTS.map((c) => `"${c}"`).join(', ')}), \`id\` (lowercase letters, digits and dashes), \`name\`, \`version\` (semver), \`modes\` (\`["light", "dark"]\`), optional \`defaultMode\`, \`extends\` (official theme ids), \`description\`, \`tags\`.
- Tokens are nested groups; a token is \`{ "$type": ..., "$value": ... }\`. A group's \`$type\` applies to its tokens. A value for one mode goes in the token's \`$extensions["dev.themegraft"].mode.dark\`.
- Colours are hex (\`#rgb\`, \`#rrggbb\`, \`#rrggbbaa\`) or \`{ "colorSpace": "srgb", "components": [r, g, b] }\` with 0–1 channels. Named colours, \`rgb()\`, \`hsl()\` and \`oklch()\` are refused.
- Dimensions are \`px\` or \`rem\`; durations \`ms\` or \`s\`; font weights 1–1000 or a name such as \`"bold"\`; easings \`[x1, y1, x2, y2]\`; shadows \`{ color, offsetX, offsetY, blur, spread }\` or a list of them.

## Required tokens (contract level 1)

${requiredTokensText()}

## Personality tokens (optional, ADR 0020)

These decide how the theme *feels*: type roles, density, borders, focus and component styles. Leave one out and a complete theme gets the default shown (an alias means "same as that token"), so set only what gives the theme its character. Text transforms take ${TEXT_TRANSFORMS.map((t) => `\`${t}\``).join(', ')}.

${personalityTokensText()}

Recipes: outlined input = \`input.borderWidth\` 1px; filled = \`input.background\` \`{color.muted}\` with \`input.borderWidth\` 0px or a border the colour of the fill; underlined = \`input.borderWidth\` 0px, \`input.borderBottomWidth\` 2px, \`input.background\` transparent (\`#00000000\`). Flat card = \`card.shadow\` none; elevated = \`card.borderWidth\` 0px with \`{shadow.md}\`; glass = translucent \`card.background\` (\`#rrggbbaa\`) with \`card.blur\` 12–20px. Pill buttons = \`button.radius\` \`{radius.full}\`. Dense = \`control.height\` 2rem and small \`table.cellPaddingY\`.

Other extra tokens are allowed (\`color.accent\`, \`color.success\`, \`font.size.xl\`, \`shadow.lg\`…); official themes define them and apps may read them.

## Contrast pairs (level 2, WCAG 2.2 AA, checked in every mode)

${contrastPairsText()}

## Rules

- Generate no CSS by hand and no token outside the theme file: the CSS comes from the theme.
- Keep light and dark both readable; a dark mode is not the light colours inverted.
- Copying another organisation's visual identity can infringe its rights.
`;
}
