import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import type { Preset } from '@primeuix/themes/types';

type Stop = '50' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900' | '950';

// PrimeUIX presets read their palettes as an absolute light-to-dark ramp and pick stops with
// `light-dark()`, which follows the `color-scheme` that each ThemeGraft theme sets per mode. So
// the ends of every ramp are the lighter and the darker of background/foreground in each mode.
const LIGHT_END = 'light-dark(var(--tg-color-background), var(--tg-color-foreground))';
const DARK_END = 'light-dark(var(--tg-color-foreground), var(--tg-color-background))';
const mix = (color: string, percent: number, other: string) =>
  `color-mix(in srgb, ${color} ${percent}%, ${other})`;

/**
 * A full 50..950 palette around one ThemeGraft color: 400 and 500 are the color itself (the
 * stops presets use for solid fills in dark and light mode), lighter stops tint towards the
 * light end, darker stops shade towards the dark end.
 */
export function themeGraftPalette(color: string): Record<Stop, string> {
  const tints = { '50': 8, '100': 16, '200': 32, '300': 60 } as const;
  const shades = { '600': 85, '700': 70, '800': 55, '900': 40, '950': 25 } as const;
  return {
    ...Object.fromEntries(Object.entries(tints).map(([k, p]) => [k, mix(color, p, LIGHT_END)])),
    '400': color,
    '500': color,
    ...Object.fromEntries(Object.entries(shades).map(([k, p]) => [k, mix(color, p, DARK_END)])),
  } as Record<Stop, string>;
}

/** Neutral ramp from the theme's background (0) to its foreground (950), per mode. */
function surfacePalette(): Record<string, string> {
  const ink = { '50': 4, '100': 8, '200': 14, '300': 24, '400': 40, '500': 55, '600': 68 };
  const deep = { '700': 80, '800': 88, '900': 93, '950': 97 };
  return {
    '0': LIGHT_END,
    ...Object.fromEntries(
      Object.entries({ ...ink, ...deep }).map(([k, p]) => [k, mix(DARK_END, p, LIGHT_END)]),
    ),
  };
}

const PRIMARY = 'var(--tg-color-primary)';
const FIELD_BORDER = mix('var(--tg-color-muted-foreground)', 40, 'var(--tg-color-border)');

/** Values that differ per color scheme in PrimeUIX presets: colors and color-bearing shadows. */
const schemeTokens = {
  surface: surfacePalette(),
  primary: {
    color: PRIMARY,
    contrastColor: 'var(--tg-color-primary-foreground)',
    hoverColor: mix(PRIMARY, 88, 'var(--tg-color-foreground)'),
    activeColor: mix(PRIMARY, 76, 'var(--tg-color-foreground)'),
  },
  highlight: {
    background: mix(PRIMARY, 14, 'var(--tg-color-surface)'),
    focusBackground: mix(PRIMARY, 22, 'var(--tg-color-surface)'),
    color: mix(PRIMARY, 55, 'var(--tg-color-foreground)'),
    focusColor: mix(PRIMARY, 45, 'var(--tg-color-foreground)'),
  },
  text: {
    color: 'var(--tg-color-foreground)',
    hoverColor: 'var(--tg-color-foreground)',
    mutedColor: 'var(--tg-color-muted-foreground)',
    hoverMutedColor: mix('var(--tg-color-muted-foreground)', 50, 'var(--tg-color-foreground)'),
  },
  content: {
    background: 'var(--tg-color-surface)',
    hoverBackground: 'var(--tg-color-muted)',
    borderColor: 'var(--tg-color-border)',
    color: 'var(--tg-color-surface-foreground)',
    hoverColor: 'var(--tg-color-surface-foreground)',
  },
  formField: {
    background: 'var(--tg-input-background, var(--tg-color-surface))',
    disabledBackground: 'var(--tg-color-muted)',
    filledBackground: 'var(--tg-color-muted)',
    filledHoverBackground: 'var(--tg-color-muted)',
    filledFocusBackground: 'var(--tg-color-muted)',
    borderColor: `var(--tg-input-border, ${FIELD_BORDER})`,
    hoverBorderColor: mix('var(--tg-color-muted-foreground)', 70, 'var(--tg-color-border)'),
    focusBorderColor: PRIMARY,
    invalidBorderColor: 'var(--tg-color-danger)',
    color: 'var(--tg-input-foreground, var(--tg-color-surface-foreground))',
    disabledColor: 'var(--tg-color-muted-foreground)',
    placeholderColor: 'var(--tg-color-muted-foreground)',
    invalidPlaceholderColor: 'var(--tg-color-danger)',
    floatLabelColor: 'var(--tg-color-muted-foreground)',
    floatLabelFocusColor: PRIMARY,
    floatLabelActiveColor: 'var(--tg-color-muted-foreground)',
    iconColor: 'var(--tg-color-muted-foreground)',
    shadow: 'var(--tg-input-shadow, var(--tg-shadow-sm))',
  },
  list: {
    option: {
      focusBackground: 'var(--tg-color-muted)',
      icon: {
        color: 'var(--tg-color-muted-foreground)',
        focusColor: 'var(--tg-color-foreground)',
      },
    },
  },
  navigation: {
    item: {
      focusBackground: 'var(--tg-color-muted)',
      activeBackground: 'var(--tg-color-muted)',
      icon: {
        color: 'var(--tg-color-muted-foreground)',
        focusColor: 'var(--tg-color-foreground)',
        activeColor: 'var(--tg-color-foreground)',
      },
    },
  },
  overlay: {
    select: {
      background: 'var(--tg-color-surface)',
      borderColor: 'var(--tg-color-border)',
      color: 'var(--tg-color-surface-foreground)',
    },
    popover: {
      background: 'var(--tg-color-surface)',
      borderColor: 'var(--tg-color-border)',
      color: 'var(--tg-color-surface-foreground)',
    },
    modal: {
      background: 'var(--tg-color-surface)',
      borderColor: 'var(--tg-color-border)',
      color: 'var(--tg-color-surface-foreground)',
    },
  },
};

// Vertical padding that gives a field or button the theme's control height (density axis).
const DENSITY_PADDING_Y = 'calc((var(--tg-control-height, 2.5rem) - 1.5rem) / 2)';

/** Values shared by both color schemes: palettes, shape, type, motion. */
const commonTokens = {
  primitive: {
    borderRadius: {
      none: '0',
      xs: 'calc(var(--tg-radius-sm) / 2)',
      sm: 'var(--tg-radius-sm)',
      md: 'var(--tg-radius-md)',
      lg: 'var(--tg-radius-lg)',
      xl: 'calc(var(--tg-radius-lg) * 1.5)',
    },
    // Severity palettes: danger, success and warning come from the theme (the optional tokens
    // fall back to the base preset's hue). info and help keep the base preset's colors.
    red: themeGraftPalette('var(--tg-color-danger)'),
    green: themeGraftPalette('var(--tg-color-success, #22c55e)'),
    orange: themeGraftPalette('var(--tg-color-warning, #f97316)'),
    yellow: themeGraftPalette('var(--tg-color-warning, #eab308)'),
    amber: themeGraftPalette('var(--tg-color-warning, #f59e0b)'),
  },
  semantic: {
    transitionDuration: 'var(--tg-motion-duration-fast)',
    typography: {
      fontFamily: 'var(--tg-font-family-body)',
      fontSize: 'var(--tg-font-size-md)',
      lineHeight: 'var(--tg-font-line-height-body)',
    },
    focusRing: {
      width: 'var(--tg-focus-width, 2px)',
      offset: 'var(--tg-focus-offset, 2px)',
      color: 'var(--tg-color-focus-ring)',
    },
    primary: themeGraftPalette(PRIMARY),
    content: { borderRadius: 'var(--tg-radius-md)' },
    formField: {
      borderRadius: 'var(--tg-input-radius, var(--tg-radius-md))',
      paddingX: 'var(--tg-input-padding-x, 0.75rem)',
      // Density (ADR 0021): the field grows with the control height (0.5rem at 2.5rem).
      paddingY: DENSITY_PADDING_Y,
    },
    overlay: {
      select: { borderRadius: 'var(--tg-radius-md)', shadow: 'var(--tg-shadow-md)' },
      popover: { borderRadius: 'var(--tg-radius-md)', shadow: 'var(--tg-shadow-md)' },
      modal: {
        borderRadius: 'var(--tg-radius-lg)',
        shadow: 'var(--tg-shadow-lg, var(--tg-shadow-md))',
      },
      navigation: { shadow: 'var(--tg-shadow-md)' },
    },
  },
  components: {
    // Component personality (ADR 0020), each with a fallback to a required token.
    card: {
      root: {
        background: 'var(--tg-card-background, var(--tg-color-surface))',
        borderRadius: 'var(--tg-card-radius, var(--tg-radius-lg))',
        color: 'var(--tg-color-surface-foreground)',
        shadow: 'var(--tg-card-shadow, var(--tg-shadow-sm))',
      },
      body: { padding: 'var(--tg-card-padding, 1.25rem)' },
      title: { fontWeight: 'var(--tg-font-weight-heading, var(--tg-font-weight-bold))' },
    },
    button: {
      root: {
        borderRadius: 'var(--tg-button-radius, var(--tg-radius-md))',
        paddingX: 'var(--tg-button-padding-x, 1rem)',
        paddingY: DENSITY_PADDING_Y,
      },
      label: { fontWeight: 'var(--tg-button-font-weight, var(--tg-font-weight-bold))' },
    },
  },
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const merge = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => {
      const [x, y] = [a[k], b[k]];
      return [k, isObject(x) && isObject(y) ? merge(x, y) : (y ?? x)];
    }),
  );

/**
 * The design-token overrides for a base preset. `@primeuix/themes` 2 (PrimeNG 20 and 21) keeps
 * colors in `semantic.colorScheme.light/dark`; 3 (PrimeNG 22) keeps them in `semantic` and
 * switches with `light-dark()`. Both are handled: the shape follows the base preset.
 */
export function themeGraftTokens(base: Preset = Aura): Preset {
  const perScheme = isObject(base.semantic) && 'colorScheme' in base.semantic;
  const colors = perScheme
    ? { colorScheme: { light: schemeTokens, dark: schemeTokens } }
    : schemeTokens;
  return { ...commonTokens, semantic: merge(commonTokens.semantic, colors) } as Preset;
}

/** Any PrimeUIX preset with every color, radius, font and shadow taken from ThemeGraft. */
export function withThemeGraft<P extends Preset>(base: P): Preset {
  return definePreset(base, themeGraftTokens(base));
}

/** Aura with every color, radius, font and shadow taken from the active ThemeGraft theme. */
export const ThemeGraftPreset: Preset = withThemeGraft(Aura);

/**
 * PrimeNG `theme.options.darkModeSelector`: PrimeNG's dark tokens follow the ThemeGraft mode
 * (the resolved one, so "system" works too) instead of the OS preference.
 */
export const THEMEGRAFT_DARK_MODE_SELECTOR = '[data-tg-mode="dark"]';
