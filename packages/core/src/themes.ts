// `@themegraft/core/themes`: the official themes, bundled at build time. A separate entry so the
// main one stays small for apps that load their own theme files.
import ember from '../../../themes/ember.json' with { type: 'json' };
import enterprise from '../../../themes/enterprise.json' with { type: 'json' };
import grove from '../../../themes/grove.json' with { type: 'json' };
import midnight from '../../../themes/midnight.json' with { type: 'json' };
import minimal from '../../../themes/minimal.json' with { type: 'json' };
import prism from '../../../themes/prism.json' with { type: 'json' };
import type { ThemeDocument } from './types.js';

/** Official themes by id, in gallery order. */
export const OFFICIAL_THEMES = Object.fromEntries(
  [minimal, enterprise, midnight, ember, prism, grove].map((t) => {
    const theme = t as unknown as ThemeDocument;
    return [theme.$extensions['dev.themegraft'].id, theme];
  }),
) as Record<string, ThemeDocument>;
