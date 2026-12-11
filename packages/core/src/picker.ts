// `<tg-theme-picker>` (ADR 0018): a framework-free control for end users to pick the theme, the
// light/dark/system mode and a brand colour. Light DOM, so each theme card can be a scope of its
// own theme and apps can restyle it. Importing this entry defines the element (browser only).
import { createRuntime } from './runtime.js';
import {
  DEFAULT_BRAND_COLOR,
  createPersonalizer,
  normalizeColor,
  pickerController,
  type ThemePickerController,
} from './personalize.js';
import { CUSTOM_THEME_ID } from './brand.js';
import { AXES, AXIS_NAMES, type AxisName } from './axes.js';
import { MODE_ATTRIBUTE, THEME_ATTRIBUTE } from './constants.js';
import type { ModePreference } from './types.js';

export type { ThemePickerController } from './personalize.js';

export const PICKER_TAG = 'tg-theme-picker';
const STYLE_ID = 'tg-theme-picker-style';

// Low specificity (:where) so an app's own CSS wins without !important.
const CSS = `
tg-theme-picker{display:block;color:var(--tg-color-surface-foreground);font-family:var(--tg-font-family-body,system-ui,sans-serif);font-size:var(--tg-font-size-sm,.8125rem);line-height:1.4}
:where(tg-theme-picker) .tgp{display:grid;gap:var(--tg-space-4,16px);padding:var(--tg-space-4,16px);background:var(--tg-color-surface);border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-lg,12px);box-shadow:var(--tg-shadow-md,none)}
:where(tg-theme-picker) .tgp-group{display:grid;gap:var(--tg-space-2,8px);min-inline-size:0;margin:0;padding:0;border:0}
:where(tg-theme-picker) .tgp-label{padding:0;font-size:.6875rem;font-weight:var(--tg-font-weight-bold,600);letter-spacing:.06em;text-transform:uppercase;color:var(--tg-color-muted-foreground)}
:where(tg-theme-picker) .tgp-sr{position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
:where(tg-theme-picker) .tgp-themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:var(--tg-space-2,8px)}
:where(tg-theme-picker) .tgp-theme{position:relative;display:grid;gap:6px;padding:5px 5px 7px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-surface);cursor:pointer;transition:border-color var(--tg-motion-duration-fast,.12s) var(--tg-motion-easing-standard,ease),box-shadow var(--tg-motion-duration-fast,.12s) var(--tg-motion-easing-standard,ease),transform var(--tg-motion-duration-fast,.12s) var(--tg-motion-easing-standard,ease)}
:where(tg-theme-picker) .tgp-theme:hover{border-color:color-mix(in oklab,var(--tg-color-primary) 45%,var(--tg-color-border));transform:translateY(-1px)}
:where(tg-theme-picker) .tgp-theme:has(:checked){border-color:var(--tg-color-primary);box-shadow:0 0 0 1px var(--tg-color-primary),var(--tg-shadow-sm,none)}
:where(tg-theme-picker) :is(.tgp-theme,.tgp-seg):has(:focus-visible){outline:2px solid var(--tg-color-focus-ring);outline-offset:2px}
:where(tg-theme-picker) .tgp-swatch{display:flex;align-items:flex-end;justify-content:space-between;block-size:46px;padding:6px 7px;border:1px solid var(--tg-color-border);border-radius:calc(var(--tg-radius-md,8px) - 2px);background:radial-gradient(120% 90% at 100% 0%,color-mix(in oklab,var(--tg-color-primary) 22%,transparent),transparent 60%),var(--tg-color-background);color:var(--tg-color-foreground);font:600 .9375rem/1 var(--tg-font-family-heading,system-ui,sans-serif)}
:where(tg-theme-picker) .tgp-dots{display:flex;gap:3px}
:where(tg-theme-picker) .tgp-dots i{inline-size:9px;block-size:9px;border-radius:50%;background:var(--tg-color-primary)}
:where(tg-theme-picker) .tgp-dots i+i{background:var(--tg-color-accent,var(--tg-color-primary))}
:where(tg-theme-picker) .tgp-dots i+i+i{background:var(--tg-color-muted-foreground)}
:where(tg-theme-picker) .tgp-name{display:flex;align-items:center;justify-content:space-between;gap:4px;padding-inline:2px;font-weight:var(--tg-font-weight-medium,500)}
:where(tg-theme-picker) .tgp-check{inline-size:14px;block-size:14px;opacity:0;color:var(--tg-color-primary);transition:opacity var(--tg-motion-duration-fast,.12s)}
:where(tg-theme-picker) .tgp-theme:has(:checked) .tgp-check{opacity:1}
:where(tg-theme-picker) .tgp-segmented{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:3px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-muted)}
:where(tg-theme-picker) .tgp-seg{display:flex;align-items:center;justify-content:center;gap:6px;min-block-size:32px;border-radius:calc(var(--tg-radius-md,8px) - 3px);color:var(--tg-color-muted-foreground);font-weight:var(--tg-font-weight-medium,500);cursor:pointer;transition:background var(--tg-motion-duration-fast,.12s),color var(--tg-motion-duration-fast,.12s)}
:where(tg-theme-picker) .tgp-seg:hover{color:var(--tg-color-foreground)}
:where(tg-theme-picker) .tgp-seg:has(:checked){background:var(--tg-color-surface);color:var(--tg-color-surface-foreground);box-shadow:var(--tg-shadow-sm,none)}
:where(tg-theme-picker) svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
:where(tg-theme-picker) .tgp-seg svg{inline-size:15px;block-size:15px}
:where(tg-theme-picker) .tgp-color{display:flex;gap:var(--tg-space-2,8px)}
:where(tg-theme-picker) .tgp-well{position:relative;flex:none;inline-size:38px;block-size:38px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tgp-brand,var(--tg-color-primary));box-shadow:inset 0 0 0 2px var(--tg-color-surface);cursor:pointer}
:where(tg-theme-picker) .tgp-well:has(:focus-visible){outline:2px solid var(--tg-color-focus-ring);outline-offset:2px}
:where(tg-theme-picker) .tgp-well input{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;cursor:pointer}
:where(tg-theme-picker) .tgp-hex{flex:1;min-inline-size:0;block-size:38px;padding:0 10px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-background);color:var(--tg-color-foreground);font:500 .8125rem var(--tg-font-family-mono,ui-monospace,monospace);text-transform:uppercase}
:where(tg-theme-picker) .tgp-hex:focus-visible{outline:2px solid var(--tg-color-focus-ring);outline-offset:1px}
:where(tg-theme-picker) .tgp-hex[aria-invalid=true]{border-color:var(--tg-color-danger)}
:where(tg-theme-picker) .tgp-more{border-top:1px solid var(--tg-color-border);padding-top:var(--tg-space-3,12px)}
:where(tg-theme-picker) .tgp-more>summary{display:flex;align-items:center;justify-content:space-between;cursor:pointer;list-style:none;border-radius:var(--tg-radius-sm,4px)}
:where(tg-theme-picker) .tgp-more>summary::-webkit-details-marker{display:none}
:where(tg-theme-picker) .tgp-more>summary::after{content:"";inline-size:7px;block-size:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform var(--tg-motion-duration-fast,.12s);color:var(--tg-color-muted-foreground)}
:where(tg-theme-picker) .tgp-more[open]>summary::after{transform:rotate(225deg)}
:where(tg-theme-picker) .tgp-more>summary:focus-visible{outline:2px solid var(--tg-color-focus-ring);outline-offset:2px}
:where(tg-theme-picker) .tgp-axes{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:var(--tg-space-2,8px) var(--tg-space-3,12px);margin-top:var(--tg-space-3,12px)}
:where(tg-theme-picker) .tgp-axis{display:grid;gap:4px;min-inline-size:0}
:where(tg-theme-picker) .tgp-axis span{font-size:.75rem;color:var(--tg-color-muted-foreground)}
:where(tg-theme-picker) .tgp-axis select{inline-size:100%;block-size:32px;padding:0 8px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-sm,6px);background:var(--tg-color-background);color:var(--tg-color-foreground);font:inherit;cursor:pointer}
:where(tg-theme-picker) .tgp-axis select:focus-visible{outline:2px solid var(--tg-color-focus-ring);outline-offset:1px}
:where(tg-theme-picker) .tgp-reset{justify-self:start;margin-top:var(--tg-space-2,8px);padding:0;border:0;background:none;color:var(--tg-color-primary);font:inherit;font-weight:var(--tg-font-weight-medium,500);cursor:pointer;text-decoration:underline;text-underline-offset:2px}
:where(tg-theme-picker) .tgp-reset:focus-visible{outline:2px solid var(--tg-color-focus-ring);outline-offset:2px}
:where(tg-theme-picker) .tgp-hint{margin:0;font-size:.75rem;color:var(--tg-color-muted-foreground)}
@media (prefers-reduced-motion:reduce){:where(tg-theme-picker) *{transition:none!important}:where(tg-theme-picker) .tgp-theme:hover{transform:none}}
`;

const ICONS: Record<ModePreference, string> = {
  light:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
};
const MODES: ModePreference[] = ['light', 'dark', 'system'];
const title = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

let instances = 0;
// Servers have no HTMLElement: the class still has to be declarable when this entry is imported.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * Give it a `controller` (see `pickerController`), or let it run on its own from attributes:
 * `themes="minimal midnight custom"`, `default-theme`, `default-mode`. Without either it waits.
 * `axes="density button nav"` limits the "Customize" section to those axes; `axes="none"` hides it.
 */
export class ThemePickerElement extends Base {
  #controller: ThemePickerController | undefined;
  #off: (() => void) | undefined;
  #owned: (() => void) | undefined;
  readonly #uid = `tgp${++instances}`;

  get controller(): ThemePickerController | undefined {
    return this.#controller;
  }

  set controller(next: ThemePickerController | undefined) {
    this.#teardown();
    this.#controller = next;
    if (this.isConnected) this.#mount();
  }

  connectedCallback(): void {
    if (!this.#controller && this.hasAttribute('themes')) this.#controller = this.#ownController();
    this.#mount();
  }

  disconnectedCallback(): void {
    this.#off?.();
    this.#off = undefined;
  }

  #teardown() {
    this.#off?.();
    this.#off = undefined;
    this.#owned?.();
    this.#owned = undefined;
  }

  #ownController(): ThemePickerController {
    const themes = (this.getAttribute('themes') ?? '').split(/[\s,]+/).filter(Boolean);
    const runtime = createRuntime({
      themes,
      defaultTheme: this.getAttribute('default-theme') ?? themes[0] ?? CUSTOM_THEME_ID,
      defaultMode: (this.getAttribute('default-mode') as ModePreference | null) ?? 'system',
    });
    const personalizer = createPersonalizer(runtime);
    this.#owned = () => {
      personalizer.destroy();
      runtime.destroy();
    };
    return pickerController(runtime, personalizer, themes);
  }

  #mount() {
    const c = this.#controller;
    if (!c) return;
    const doc = this.ownerDocument;
    if (!doc.getElementById(STYLE_ID)) {
      const style = doc.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      doc.head.prepend(style);
    }
    const id = this.#uid;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const svg = (paths: string) => {
      const node = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      node.setAttribute('viewBox', '0 0 24 24');
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = paths; // static markup from this file only
      return node;
    };
    const radio = (name: string, value: string) => {
      const input = el('input', 'tgp-sr');
      Object.assign(input, { type: 'radio', name: `${id}-${name}`, value });
      return input;
    };
    const group = (label: string) => {
      const fieldset = el('fieldset', 'tgp-group');
      fieldset.append(el('legend', 'tgp-label', label));
      return fieldset;
    };

    const root = el('div', 'tgp');
    const custom = c.themes.includes(c.customThemeId);

    // Themes: every card is a scope of its own theme, so it previews itself.
    const themeGroup = group('Theme');
    const list = el('div', 'tgp-themes');
    const swatches: HTMLElement[] = [];
    for (const theme of c.themes) {
      const card = el('label', 'tgp-theme');
      const input = radio('theme', theme);
      input.dataset['testid'] = `tgp-theme-${theme}`;
      input.addEventListener('change', () =>
        theme === c.customThemeId
          ? c.setColor(c.getColor() ?? DEFAULT_BRAND_COLOR)
          : c.setTheme(theme),
      );
      const swatch = el('span', 'tgp-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      swatch.setAttribute(THEME_ATTRIBUTE, theme);
      const dots = el('span', 'tgp-dots');
      dots.append(el('i'), el('i'), el('i'));
      swatch.append(el('span', '', 'Aa'), dots);
      const name = el('span', 'tgp-name', theme === c.customThemeId ? 'Custom' : title(theme));
      const check = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
      check.setAttribute('class', 'tgp-check');
      name.append(check);
      card.append(input, swatch, name);
      list.append(card);
      swatches.push(swatch);
    }
    themeGroup.append(list);

    // Mode: a segmented radio group (arrow keys move between options natively).
    const modeGroup = group('Appearance');
    const seg = el('div', 'tgp-segmented');
    for (const mode of MODES) {
      const option = el('label', 'tgp-seg');
      const input = radio('mode', mode);
      input.dataset['testid'] = `tgp-mode-${mode}`;
      input.addEventListener('change', () => c.setMode(mode));
      option.append(input, svg(ICONS[mode]), title(mode));
      seg.append(option);
    }
    modeGroup.append(seg);
    root.append(themeGroup, modeGroup);

    // Brand colour: native colour well plus a hex field for keyboards and pasting.
    let well: HTMLInputElement | undefined;
    let hex: HTMLInputElement | undefined;
    let hint: HTMLElement | undefined;
    const HINT = 'Text colours adjust automatically to stay readable (WCAG AA).';
    if (custom) {
      const colorGroup = el('div', 'tgp-group');
      const label = el('label', 'tgp-label', 'Brand colour');
      label.htmlFor = `${id}-hex`;
      const row = el('div', 'tgp-color');
      const wellLabel = el('label', 'tgp-well');
      well = el('input');
      Object.assign(well, { type: 'color', title: 'Pick a brand colour' });
      well.setAttribute('aria-label', 'Brand colour picker');
      well.dataset['testid'] = 'tgp-color';
      wellLabel.append(well);
      hex = el('input', 'tgp-hex');
      Object.assign(hex, {
        id: `${id}-hex`,
        type: 'text',
        spellcheck: false,
        autocomplete: 'off',
        maxLength: 7,
        placeholder: '#6D5EFC',
      });
      hex.setAttribute('aria-describedby', `${id}-hint`);
      hex.dataset['testid'] = 'tgp-hex';
      hint = el('p', 'tgp-hint', HINT);
      hint.id = `${id}-hint`;
      hint.setAttribute('aria-live', 'polite');
      const pick = (value: string) => {
        const next = normalizeColor(value.startsWith('#') ? value : `#${value}`);
        hex!.setAttribute('aria-invalid', String(!next));
        hint!.textContent = next ? HINT : 'Use a hex colour such as #6D5EFC.';
        if (next) c.setColor(next);
      };
      well.addEventListener('input', () => pick(well!.value));
      hex.addEventListener('change', () => pick(hex!.value.trim()));
      hex.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') pick(hex!.value.trim());
      });
      row.append(wellLabel, hex);
      colorGroup.append(label, row, hint);
      root.append(colorGroup);
    }

    // Customize (ADR 0021): one select per axis, "Theme" keeps what the theme defines.
    const selects = new Map<AxisName, HTMLSelectElement>();
    const wanted = this.getAttribute('axes');
    const shown =
      wanted === null ? AXIS_NAMES : AXIS_NAMES.filter((a) => wanted.split(/[\s,]+/).includes(a));
    const setAxis = c.setAxis?.bind(c);
    if (setAxis && c.getAxes && shown.length > 0) {
      const more = el('details', 'tgp-more');
      more.dataset['testid'] = 'tgp-customize';
      const summary = el('summary', 'tgp-label', 'Customize');
      const grid = el('div', 'tgp-axes');
      for (const axis of shown) {
        const def = AXES[axis];
        const field = el('label', 'tgp-axis');
        const select = el('select');
        select.dataset['testid'] = `tgp-axis-${axis}`;
        select.append(Object.assign(el('option', '', 'Theme'), { value: '' }));
        for (const [value, label] of Object.entries(def.values)) {
          select.append(Object.assign(el('option', '', label), { value }));
        }
        select.addEventListener('change', () => setAxis(axis, (select.value || null) as never));
        field.append(el('span', '', def.label), select);
        grid.append(field);
        selects.set(axis, select);
      }
      const reset = el('button', 'tgp-reset', 'Reset to theme');
      reset.setAttribute('type', 'button');
      reset.dataset['testid'] = 'tgp-axes-reset';
      reset.addEventListener('click', () => {
        for (const axis of shown) setAxis(axis, null);
      });
      more.append(summary, grid, reset);
      root.append(more);
    }

    const render = () => {
      const theme = c.getTheme();
      const mode = c.getMode();
      const resolved = c.getResolvedMode();
      for (const input of root.querySelectorAll<HTMLInputElement>('input[type=radio]')) {
        input.checked = input.name.endsWith('-theme')
          ? input.value === theme
          : input.value === mode;
      }
      for (const swatch of swatches) swatch.setAttribute(MODE_ATTRIBUTE, resolved);
      const color = c.getColor() ?? DEFAULT_BRAND_COLOR;
      if (well && hex && doc.activeElement !== hex) {
        well.value = color;
        hex.value = color.toUpperCase();
        hex.removeAttribute('aria-invalid');
      }
      this.style.setProperty('--tgp-brand', color);
      const axes = c.getAxes?.() ?? {};
      for (const [axis, select] of selects) select.value = axes[axis] ?? '';
    };

    this.replaceChildren(root);
    this.setAttribute('role', 'group');
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', 'Theme settings');
    this.#off = c.subscribe(render);
    render();
  }
}

// The styles target this tag name, so the element is only ever defined under it.
if (globalThis.customElements && !customElements.get(PICKER_TAG)) {
  customElements.define(PICKER_TAG, ThemePickerElement);
}
