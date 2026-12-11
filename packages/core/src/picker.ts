// `<tg-theme-picker>` (ADRs 0018, 0025): a framework-free control for end users to pick the theme,
// the light/dark/system mode, a brand colour and every customization axis, and to share, preview,
// undo and save looks. Light DOM, so each theme card can be a scope of its own theme and apps can
// restyle it. Importing this entry defines the element (browser only).
import { createRuntime } from './runtime.js';
import {
  DEFAULT_BRAND_COLOR,
  createPersonalizer,
  normalizeColor,
  pickerController,
  type BrandOptions,
  type ThemePickerController,
} from './personalize.js';
import { CUSTOM_THEME_ID, THEME_CONTRAST_LEVELS, THEME_VARIANTS } from './brand.js';
import { AXES, AXIS_GROUPS, AXIS_NAMES, type AxisName } from './axes.js';
import { MODE_ATTRIBUTE, THEME_ATTRIBUTE } from './constants.js';
import { pickerLabels, type PickerLabels, type PickerLabelsInput } from './picker-labels.js';
import type { ModePreference } from './types.js';

export type { ThemePickerController } from './personalize.js';
export {
  EN_LABELS,
  PICKER_LOCALES,
  PT_BR_LABELS,
  pickerLabels,
  type PickerLabels,
  type PickerLabelsInput,
  type PickerLocale,
} from './picker-labels.js';

export const PICKER_TAG = 'tg-theme-picker';
const STYLE_ID = 'tg-theme-picker-style';

// Low specificity (:where) so an app's own CSS wins without !important.
const P = ':where(tg-theme-picker)';
const RING = 'outline:2px solid var(--tg-color-focus-ring);outline-offset:2px';
const FAST = 'var(--tg-motion-duration-fast,.12s) var(--tg-motion-easing-standard,ease)';
const CSS = `
tg-theme-picker{display:block;color:var(--tg-color-surface-foreground);font-family:var(--tg-font-family-body,system-ui,sans-serif);font-size:var(--tg-font-size-sm,.8125rem);line-height:1.4}
${P} .tgp{display:grid;gap:var(--tg-space-4,16px);padding:var(--tg-space-4,16px);background:var(--tg-color-surface);border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-lg,12px);box-shadow:var(--tg-shadow-md,none)}
${P} .tgp-group{display:grid;gap:var(--tg-space-2,8px);min-inline-size:0;margin:0;padding:0;border:0}
${P} .tgp-label{padding:0;font-size:.6875rem;font-weight:var(--tg-font-weight-bold,600);letter-spacing:.06em;text-transform:uppercase;color:var(--tg-color-muted-foreground)}
${P} .tgp-sr{position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
${P} [hidden]{display:none!important}
${P} :is(.tgp,.tgp *){box-sizing:border-box}
${P} .tgp-bar{display:flex;align-items:center;gap:4px}
${P} .tgp-bar .tgp-link{margin-inline-start:auto}
${P} .tgp-icon{display:inline-grid;place-items:center;inline-size:32px;block-size:32px;padding:0;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-surface);color:var(--tg-color-surface-foreground);cursor:pointer;transition:background ${FAST},color ${FAST}}
${P} .tgp-icon:hover:not(:disabled){background:var(--tg-color-muted)}
${P} .tgp-icon:disabled{color:var(--tg-color-muted-foreground);opacity:.55;cursor:not-allowed}
${P} .tgp-icon svg{inline-size:16px;block-size:16px}
${P} :is(.tgp-icon,.tgp-btn,.tgp-link,.tgp-input,.tgp-axis select,.tgp-range,.tgp-more>summary,.tgp-check input):focus-visible{${RING}}
${P} .tgp-preview{display:grid;gap:var(--tg-space-2,8px);padding:var(--tg-space-3,12px);border:1px solid var(--tg-color-primary);border-radius:var(--tg-radius-md,8px);background:color-mix(in oklab,var(--tg-color-primary) 8%,var(--tg-color-surface))}
${P} .tgp-preview p{margin:0;font-weight:var(--tg-font-weight-medium,500)}
${P} .tgp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--tg-space-2,8px)}
${P} .tgp-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-block-size:32px;padding:0 12px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-surface);color:var(--tg-color-surface-foreground);font:inherit;font-weight:var(--tg-font-weight-medium,500);cursor:pointer;transition:background ${FAST},border-color ${FAST}}
${P} .tgp-btn:hover{background:var(--tg-color-muted)}
${P} .tgp-btn.tgp-primary{border-color:var(--tg-color-primary);background:var(--tg-color-primary);color:var(--tg-color-primary-foreground)}
${P} .tgp-btn.tgp-primary:hover{background:color-mix(in oklab,var(--tg-color-primary) 88%,var(--tg-color-foreground))}
${P} .tgp-btn svg{inline-size:14px;block-size:14px}
${P} .tgp-themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:var(--tg-space-2,8px)}
${P} .tgp-theme{position:relative;display:grid;gap:6px;padding:5px 5px 7px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-surface);cursor:pointer;transition:border-color ${FAST},box-shadow ${FAST},transform ${FAST}}
${P} .tgp-theme:hover{border-color:color-mix(in oklab,var(--tg-color-primary) 45%,var(--tg-color-border));transform:translateY(-1px)}
${P} .tgp-theme:has(:checked){border-color:var(--tg-color-primary);box-shadow:0 0 0 1px var(--tg-color-primary),var(--tg-shadow-sm,none)}
${P} :is(.tgp-theme,.tgp-seg,.tgp-well):has(:focus-visible){${RING}}
${P} .tgp-swatch{display:flex;align-items:flex-end;justify-content:space-between;block-size:46px;padding:6px 7px;border:1px solid var(--tg-color-border);border-radius:calc(var(--tg-radius-md,8px) - 2px);background:radial-gradient(120% 90% at 100% 0%,color-mix(in oklab,var(--tg-color-primary) 22%,transparent),transparent 60%),var(--tg-color-background);color:var(--tg-color-foreground);font:600 .9375rem/1 var(--tg-font-family-heading,system-ui,sans-serif)}
${P} .tgp-dots{display:flex;gap:3px}
${P} .tgp-dots i{inline-size:9px;block-size:9px;border-radius:50%;background:var(--tg-color-primary)}
${P} .tgp-dots i+i{background:var(--tg-color-accent,var(--tg-color-primary))}
${P} .tgp-dots i+i+i{background:var(--tg-color-muted-foreground)}
${P} .tgp-name{display:flex;align-items:center;justify-content:space-between;gap:4px;min-inline-size:0;padding-inline:2px;font-weight:var(--tg-font-weight-medium,500)}
${P} .tgp-name>span{min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${P} .tgp-tick{inline-size:14px;block-size:14px;opacity:0;color:var(--tg-color-primary);transition:opacity ${FAST}}
${P} .tgp-theme:has(:checked) .tgp-tick{opacity:1}
${P} .tgp-segmented{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;padding:3px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-muted)}
${P} .tgp-seg{display:flex;align-items:center;justify-content:center;gap:6px;min-block-size:32px;border-radius:calc(var(--tg-radius-md,8px) - 3px);color:var(--tg-color-muted-foreground);font-weight:var(--tg-font-weight-medium,500);cursor:pointer;transition:background ${FAST},color ${FAST}}
${P} .tgp-seg:hover{color:var(--tg-color-foreground)}
${P} .tgp-seg:has(:checked){background:var(--tg-color-surface);color:var(--tg-color-surface-foreground);box-shadow:var(--tg-shadow-sm,none)}
${P} svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
${P} .tgp-seg svg{inline-size:15px;block-size:15px}
${P} .tgp-color{display:flex;gap:var(--tg-space-2,8px);min-inline-size:0}
${P} .tgp-well{position:relative;flex:none;inline-size:38px;block-size:38px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tgp-well,var(--tg-color-primary));box-shadow:inset 0 0 0 2px var(--tg-color-surface);cursor:pointer}
${P} .tgp-well input{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;cursor:pointer}
${P} .tgp-input{flex:1;inline-size:100%;min-inline-size:0;block-size:38px;padding:0 10px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px);background:var(--tg-color-background);color:var(--tg-color-foreground);font:inherit}
${P} .tgp-hex{font:500 .8125rem var(--tg-font-family-mono,ui-monospace,monospace);text-transform:uppercase}
${P} .tgp-input[aria-invalid=true]{border-color:var(--tg-color-danger);box-shadow:inset 3px 0 0 var(--tg-color-danger)}
${P} .tgp-more{border-top:1px solid var(--tg-color-border);padding-top:var(--tg-space-3,12px)}
${P} .tgp-more>summary{display:flex;align-items:center;gap:8px;cursor:pointer;list-style:none;border-radius:var(--tg-radius-sm,4px)}
${P} .tgp-more>summary::-webkit-details-marker{display:none}
${P} .tgp-more>summary::after{content:"";margin-inline-start:auto;inline-size:7px;block-size:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);transition:transform ${FAST};color:var(--tg-color-muted-foreground)}
${P} .tgp-more[open]>summary::after{transform:rotate(225deg)}
${P} .tgp-body{display:grid;gap:var(--tg-space-3,12px);margin-top:var(--tg-space-3,12px)}
${P} .tgp-sub{padding:0;border:0;border-top:1px dashed var(--tg-color-border);padding-top:var(--tg-space-2,8px)}
${P} .tgp-sub:first-child{border-top:0;padding-top:0}
${P} .tgp-sub>summary{font-size:.8125rem;font-weight:var(--tg-font-weight-medium,500);letter-spacing:0;text-transform:none;color:var(--tg-color-surface-foreground)}
${P} .tgp-count{display:inline-grid;place-items:center;min-inline-size:18px;block-size:18px;padding:0 5px;border-radius:9px;background:var(--tg-color-primary);color:var(--tg-color-primary-foreground);font-size:.6875rem;font-weight:var(--tg-font-weight-bold,600)}
${P} .tgp-axes{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:var(--tg-space-2,8px) var(--tg-space-3,12px);margin-top:var(--tg-space-2,8px)}
${P} .tgp-axis{display:grid;gap:4px;min-inline-size:0}
${P} .tgp-axis>span{font-size:.75rem;color:var(--tg-color-muted-foreground)}
${P} .tgp-axis select{inline-size:100%;min-inline-size:0;block-size:32px;padding:0 8px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-sm,6px);background:var(--tg-color-background);color:var(--tg-color-foreground);font:inherit;cursor:pointer}
${P} .tgp-wide{grid-column:1/-1}
${P} .tgp-check{display:flex;align-items:center;gap:8px;cursor:pointer}
${P} .tgp-check input{inline-size:16px;block-size:16px;margin:0;accent-color:var(--tg-color-primary)}
${P} .tgp-range{inline-size:100%;accent-color:var(--tg-color-primary)}
${P} .tgp-link{justify-self:start;padding:0;border:0;background:none;color:var(--tg-color-primary);font:inherit;font-weight:var(--tg-font-weight-medium,500);cursor:pointer;text-decoration:underline;text-underline-offset:2px}
${P} .tgp-hint{margin:0;font-size:.75rem;color:var(--tg-color-muted-foreground)}
${P} .tgp-error{margin:0;padding-inline-start:8px;border-inline-start:3px solid var(--tg-color-danger);font-size:.75rem;color:var(--tg-color-foreground)}
${P} .tgp-looks{display:grid;gap:4px;margin:0;padding:0;list-style:none}
${P} .tgp-looks li{display:flex;align-items:center;gap:6px;padding:4px 4px 4px 10px;border:1px solid var(--tg-color-border);border-radius:var(--tg-radius-md,8px)}
${P} .tgp-looks li.tgp-hint{padding:0;border:0}
${P} .tgp-looks li>span{flex:1;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:var(--tg-font-weight-medium,500)}
${P} .tgp-status{min-block-size:1em;margin:0;font-size:.75rem;color:var(--tg-color-muted-foreground)}
${P} .tgp-status:empty{display:none}
@media (prefers-reduced-motion:reduce){${P} *{transition:none!important}${P} .tgp-theme:hover{transform:none}}
`;

const ICONS = {
  light:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  system: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
};
const MODES: ModePreference[] = ['light', 'dark', 'system'];
const title = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
const fill = (text: string, name: string) => text.replace('{name}', name);

let instances = 0;
// Servers have no HTMLElement: the class still has to be declarable when this entry is imported.
const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * Give it a `controller` (see `pickerController`), or let it run on its own from attributes:
 * `themes="minimal midnight custom"`, `default-theme`, `default-mode`. Without either it waits.
 * `axes="density button nav"` limits the "Customize" section to those axes; `axes="none"` hides it.
 * `locale="pt-BR"` switches the built-in text; `labels` (property, or JSON attribute) overrides any
 * string. `url-param` (default `tg`) names the query parameter of "Copy link".
 */
export class ThemePickerElement extends Base {
  static get observedAttributes(): string[] {
    return ['axes', 'locale', 'labels', 'url-param'];
  }

  #controller: ThemePickerController | undefined;
  #labels: PickerLabelsInput | undefined;
  #off: (() => void) | undefined;
  #owned: (() => void) | undefined;
  #autoLabel: string | undefined;
  readonly #uid = `tgp${++instances}`;

  get controller(): ThemePickerController | undefined {
    return this.#controller;
  }

  set controller(next: ThemePickerController | undefined) {
    this.#teardown();
    this.#controller = next;
    if (this.isConnected) this.#mount();
  }

  /** Strings to override (any subset, merged over the `locale` pack). */
  get labels(): PickerLabelsInput | undefined {
    return this.#labels;
  }

  set labels(next: PickerLabelsInput | undefined) {
    this.#labels = next ?? undefined;
    this.#remount();
  }

  connectedCallback(): void {
    if (!this.#controller && this.hasAttribute('themes')) this.#controller = this.#ownController();
    this.#mount();
  }

  disconnectedCallback(): void {
    this.#off?.();
    this.#off = undefined;
  }

  attributeChangedCallback(_name: string, before: string | null, after: string | null): void {
    if (before !== after) this.#remount();
  }

  #remount() {
    if (!this.isConnected || !this.#controller) return;
    this.#off?.();
    this.#off = undefined;
    this.#mount();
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
    let destroyed = false;
    let settings: { destroy(): void } | undefined;
    this.#owned = () => {
      destroyed = true;
      settings?.destroy();
      personalizer.destroy();
      runtime.destroy();
    };
    // Share, preview, undo and looks load after the first paint (a separate chunk).
    void import('./settings.js').then(({ createSettings }) => {
      if (destroyed) return;
      const s = createSettings(runtime, personalizer, { urlParam: this.#urlParam() });
      settings = s;
      const owned = this.#owned;
      this.#owned = undefined; // keep the runtime: the setter below tears down the old controller
      this.controller = pickerController(runtime, personalizer, themes, s);
      this.#owned = owned;
    });
    return pickerController(runtime, personalizer, themes);
  }

  #urlParam() {
    return this.getAttribute('url-param') || 'tg';
  }

  #text(): PickerLabels {
    let fromAttr: PickerLabelsInput | undefined;
    const raw = this.getAttribute('labels');
    if (raw) {
      try {
        fromAttr = JSON.parse(raw) as PickerLabelsInput;
      } catch {
        // Not JSON: the attribute is ignored, the built-in text stays.
      }
    }
    const locale = this.getAttribute('locale') ?? this.ownerDocument.documentElement.lang;
    return pickerLabels(locale, fromAttr, this.#labels);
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
    const L = this.#text();
    const id = this.#uid;
    const settings = c.settings;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const svg = (paths: string, cls = '') => {
      const node = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      node.setAttribute('viewBox', '0 0 24 24');
      node.setAttribute('aria-hidden', 'true');
      if (cls) node.setAttribute('class', cls);
      node.innerHTML = paths; // static markup from this file only
      return node;
    };
    const testid = <T extends HTMLElement>(node: T, value: string) => {
      node.dataset['testid'] = value;
      return node;
    };
    const button = (text: string, cls = 'tgp-btn', icon?: string) => {
      const node = el('button', cls);
      node.type = 'button';
      if (icon) node.append(svg(icon));
      if (text) node.append(text);
      return node;
    };
    const iconButton = (label: string, icon: string) => {
      const node = button('', 'tgp-icon', icon);
      node.setAttribute('aria-label', label);
      node.title = label;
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
    const section = (label: string, cls = 'tgp-more') => {
      const details = el('details', cls);
      const summary = el('summary', 'tgp-label');
      summary.append(el('span', '', label));
      const body = el('div', 'tgp-body');
      details.append(summary, body);
      return { details, summary, body };
    };
    const select = (options: [string, string][]) => {
      const node = el('select');
      for (const [value, label] of options) {
        node.append(Object.assign(el('option', '', label), { value }));
      }
      return node;
    };
    const field = (label: string, control: HTMLElement, cls = 'tgp-axis') => {
      const wrap = el('label', cls);
      wrap.append(el('span', '', label), control);
      return wrap;
    };
    // A colour well (mouse) plus a hex field (keyboard, paste); `pick` gets valid `#rrggbb`.
    const colorInput = (
      key: string,
      label: string,
      pickerLabel: string,
      pick: (hex: string) => void,
    ) => {
      const row = el('div', 'tgp-color');
      const wellLabel = el('label', 'tgp-well');
      const well = el('input');
      Object.assign(well, { type: 'color', title: pickerLabel });
      well.setAttribute('aria-label', pickerLabel);
      wellLabel.append(well);
      const hex = el('input', 'tgp-input tgp-hex');
      Object.assign(hex, {
        id: `${id}-${key}`,
        type: 'text',
        spellcheck: false,
        autocomplete: 'off',
        maxLength: 7,
        placeholder: '#6D5EFC',
      });
      hex.setAttribute('aria-label', label);
      // Text only while shown, so hidden copies never match a search for the message.
      const error = el('p', 'tgp-error');
      error.id = `${id}-${key}-error`;
      error.hidden = true;
      error.setAttribute('role', 'alert'); // announced when its text appears
      hex.setAttribute('aria-describedby', error.id);
      const take = (value: string) => {
        const next = normalizeColor(value.startsWith('#') ? value : `#${value}`);
        hex.setAttribute('aria-invalid', String(!next));
        error.hidden = !!next;
        error.textContent = next ? '' : L.brandInvalid;
        if (next) pick(next);
      };
      well.addEventListener('input', () => take(well.value));
      hex.addEventListener('change', () => take(hex.value.trim()));
      hex.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') take(hex.value.trim());
      });
      row.append(wellLabel, hex);
      const show = (value: string) => {
        wellLabel.style.setProperty('--tgp-well', value);
        if (doc.activeElement === hex) return;
        well.value = value;
        hex.value = value.toUpperCase();
        hex.removeAttribute('aria-invalid');
        error.hidden = true;
        error.textContent = '';
      };
      return { row, well, hex, error, show };
    };

    const root = el('div', 'tgp');
    // Messages for everyone, announced politely to screen readers.
    const status = testid(el('p', 'tgp-status'), 'tgp-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const say = (text: string) => {
      status.textContent = '';
      // A fresh text node, so the same message twice is announced twice.
      queueMicrotask(() => (status.textContent = text));
    };

    // Toolbar: undo, redo and reset all (with a settings controller).
    let undo: HTMLButtonElement | undefined;
    let redo: HTMLButtonElement | undefined;
    let preview: HTMLElement | undefined;
    if (settings) {
      const bar = el('div', 'tgp-bar');
      undo = testid(iconButton(L.undo, ICONS.undo), 'tgp-undo');
      redo = testid(iconButton(L.redo, ICONS.redo), 'tgp-redo');
      undo.addEventListener('click', () => settings.undo());
      redo.addEventListener('click', () => settings.redo());
      const reset = testid(button(L.resetAll, 'tgp-link'), 'tgp-reset-all');
      reset.addEventListener('click', () => {
        settings.reset();
        say(L.resetDone);
      });
      bar.append(undo, redo, reset);

      // A shared look on screen but not stored yet: keep it or go back.
      preview = testid(el('div', 'tgp-preview'), 'tgp-preview');
      preview.setAttribute('role', 'region');
      preview.setAttribute('aria-label', L.previewing);
      const keep = testid(button(L.keep, 'tgp-btn tgp-primary'), 'tgp-keep');
      const discard = testid(button(L.discard), 'tgp-discard');
      keep.addEventListener('click', () => {
        settings.commit();
        say(L.kept);
      });
      discard.addEventListener('click', () => {
        settings.discard();
        say(L.discarded);
      });
      const actions = el('div', 'tgp-row');
      actions.append(keep, discard);
      preview.append(el('p', '', L.previewing), actions);
      root.append(bar, preview);
    }

    const custom = c.themes.includes(c.customThemeId);

    // Themes: every card is a scope of its own theme, so it previews itself.
    const themeGroup = group(L.theme);
    const list = el('div', 'tgp-themes');
    const swatches: HTMLElement[] = [];
    for (const theme of c.themes) {
      const card = el('label', 'tgp-theme');
      const input = testid(radio('theme', theme), `tgp-theme-${theme}`);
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
      const label = L.themeNames[theme] ?? (theme === c.customThemeId ? L.custom : title(theme));
      const name = el('span', 'tgp-name');
      const text = el('span', '', label);
      text.title = label; // the full name when it is cut short
      name.append(text, svg(ICONS.tick, 'tgp-tick'));
      card.append(input, swatch, name);
      list.append(card);
      swatches.push(swatch);
    }
    themeGroup.append(list);

    // Mode: a segmented radio group (arrow keys move between options natively).
    const modeGroup = group(L.appearance);
    const seg = el('div', 'tgp-segmented');
    for (const mode of MODES) {
      const option = el('label', 'tgp-seg');
      const input = testid(radio('mode', mode), `tgp-mode-${mode}`);
      input.addEventListener('change', () => c.setMode(mode));
      option.append(input, svg(ICONS[mode]), L.modes[mode]);
      seg.append(option);
    }
    modeGroup.append(seg);
    root.append(themeGroup, modeGroup);

    // Brand colour, and how it becomes a theme (ADR 0024 options).
    let brand: ReturnType<typeof colorInput> | undefined;
    let options: (() => void) | undefined;
    if (custom) {
      const colorGroup = el('div', 'tgp-group');
      brand = colorInput('hex', L.brand, L.brandPicker, (hex) => c.setColor(hex));
      testid(brand.well, 'tgp-color');
      testid(brand.hex, 'tgp-hex');
      const label = el('label', 'tgp-label', L.brand);
      label.htmlFor = brand.hex.id;
      brand.hex.removeAttribute('aria-label');
      const hint = el('p', 'tgp-hint', L.brandHint);
      hint.id = `${id}-hint`;
      brand.hex.setAttribute('aria-describedby', `${brand.error.id} ${hint.id}`);
      colorGroup.append(label, brand.row, brand.error, hint);

      const getOptions = c.getColorOptions?.bind(c);
      const setOptions = c.setColorOptions?.bind(c);
      if (getOptions && setOptions) {
        const more = section(L.brandOptions, 'tgp-more tgp-sub');
        testid(more.details, 'tgp-brand-options');
        const change = (patch: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...getOptions(), ...patch };
          for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
          setOptions(next as BrandOptions);
        };
        const grid = el('div', 'tgp-axes');
        const neutral = colorInput('neutral', L.neutral, L.neutralPicker, (hex) =>
          change({ neutral: hex }),
        );
        testid(neutral.hex, 'tgp-neutral');
        const clear = testid(button(L.neutralClear), 'tgp-neutral-clear');
        clear.addEventListener('click', () => change({ neutral: undefined }));
        neutral.row.append(clear);
        const neutralField = el('div', 'tgp-axis tgp-wide');
        const neutralLabel = el('label', '', L.neutral);
        neutralLabel.htmlFor = neutral.hex.id;
        neutralField.append(neutralLabel, neutral.row, neutral.error);
        const contrast = testid(
          select(Object.keys(THEME_CONTRAST_LEVELS).map((k) => [k, L.contrasts[k as 'high']])),
          'tgp-contrast',
        );
        contrast.addEventListener('change', () =>
          change({ contrast: contrast.value as BrandOptions['contrast'] }),
        );
        const variant = testid(
          select(THEME_VARIANTS.map((k) => [k, L.variants[k]])),
          'tgp-variant',
        );
        variant.addEventListener('change', () =>
          change({ variant: variant.value as BrandOptions['variant'] }),
        );
        const saturation = testid(el('input', 'tgp-range'), 'tgp-saturation');
        Object.assign(saturation, { type: 'range', min: '0', max: '2', step: '0.05' });
        const pct = (value: number) => `${Math.round(value * 100)}%`;
        // One change (one undo step) per release, not one per pixel dragged.
        saturation.addEventListener('change', () =>
          change({ saturation: Number(saturation.value) }),
        );
        saturation.addEventListener('input', () =>
          saturation.setAttribute('aria-valuetext', pct(Number(saturation.value))),
        );
        grid.append(
          neutralField,
          field(L.contrast, contrast),
          field(L.variant, variant),
          field(L.saturation, saturation, 'tgp-axis tgp-wide'),
        );
        more.body.append(grid);
        colorGroup.append(more.details);
        options = () => {
          const o = getOptions();
          neutral.show(o.neutral ?? '#808080');
          neutral.hex.placeholder = L.neutralAuto;
          if (!o.neutral && doc.activeElement !== neutral.hex) neutral.hex.value = '';
          clear.hidden = !o.neutral;
          contrast.value = o.contrast ?? 'standard';
          variant.value = o.variant ?? 'tonal';
          saturation.value = String(o.saturation ?? 1);
          saturation.setAttribute('aria-valuetext', pct(o.saturation ?? 1));
        };
      }
      root.append(colorGroup);
    }

    // Customize (ADRs 0021, 0022, 0025): grouped from axis metadata, "Theme" keeps the theme's own.
    const selects = new Map<AxisName, HTMLSelectElement>();
    const counts: [HTMLElement, AxisName[]][] = [];
    let legible: HTMLInputElement | undefined;
    let nav: { field: HTMLElement; show: (hex: string) => void } | undefined;
    const wanted = this.getAttribute('axes');
    const shown =
      wanted === null ? AXIS_NAMES : AXIS_NAMES.filter((a) => wanted.split(/[\s,]+/).includes(a));
    const setAxis = c.setAxis?.bind(c);
    if (setAxis && c.getAxes && shown.length > 0) {
      const more = section(L.customize);
      testid(more.details, 'tgp-customize');
      for (const g of AXIS_GROUPS) {
        const axes = shown.filter((a) => AXES[a].group === g);
        if (axes.length === 0) continue;
        const sub = section(L.groups[g], 'tgp-more tgp-sub');
        testid(sub.details, `tgp-group-${g}`);
        const count = el('span', 'tgp-count');
        count.setAttribute('aria-hidden', 'true');
        sub.summary.append(count);
        counts.push([count, axes]);
        const grid = el('div', 'tgp-axes');
        if (g === 'accessibility' && shown.includes('font')) {
          const check = el('label', 'tgp-check tgp-wide');
          legible = testid(el('input'), 'tgp-legible');
          legible.type = 'checkbox';
          legible.addEventListener('change', () =>
            setAxis('font', legible!.checked ? 'legible' : null),
          );
          check.append(legible, L.legibleFont);
          grid.append(check);
        }
        for (const axis of axes) {
          const def = AXES[axis];
          const text = L.axes[axis];
          const values = Object.keys(def.values).map((value): [string, string] => [
            value,
            'system' in def && value === 'system'
              ? L.followSystem
              : ((text.values as Record<string, string>)[value] ?? value),
          ]);
          const control = testid(select([['', L.themeValue], ...values]), `tgp-axis-${axis}`);
          control.addEventListener('change', () => setAxis(axis, (control.value || null) as never));
          grid.append(field(text.label, control));
          selects.set(axis, control);
          if (axis === 'nav' && c.setNavColor) {
            const setNav = c.setNavColor.bind(c);
            const input = colorInput('nav', L.navColor, L.navPicker, (hex) => setNav(hex));
            testid(input.well, 'tgp-nav-color');
            testid(input.hex, 'tgp-nav-hex');
            const navField = el('div', 'tgp-axis tgp-wide');
            const navLabel = el('label', '', L.navColor);
            navLabel.htmlFor = input.hex.id;
            input.hex.removeAttribute('aria-label');
            navField.append(navLabel, input.row, input.error);
            grid.append(navField);
            nav = { field: navField, show: input.show };
          }
        }
        sub.body.append(grid);
        more.body.append(sub.details);
      }
      const reset = testid(button(L.resetAxes, 'tgp-link'), 'tgp-axes-reset');
      reset.addEventListener('click', () => {
        for (const axis of shown) setAxis(axis, null);
      });
      more.body.append(reset);
      root.append(more.details);
    }

    // Share: a code or a link; a pasted code is previewed first.
    let looks: { list: HTMLUListElement; key: string } | undefined;
    if (settings) {
      const share = section(L.share);
      testid(share.details, 'tgp-share');
      const pasteId = `${id}-paste`;
      const paste = testid(el('input', 'tgp-input tgp-hex'), 'tgp-paste');
      Object.assign(paste, {
        id: pasteId,
        type: 'text',
        spellcheck: false,
        autocomplete: 'off',
        placeholder: L.pastePlaceholder,
      });
      paste.style.textTransform = 'none';
      const copy = async (text: string, done: string) => {
        try {
          await navigator.clipboard.writeText(text);
          say(done);
        } catch {
          // No clipboard (permissions, http): leave the text selected for a manual copy.
          paste.value = text;
          paste.focus();
          paste.select();
          say(L.copyFailed);
        }
      };
      const copyCode = testid(button(L.copyCode, 'tgp-btn', ICONS.copy), 'tgp-copy-code');
      copyCode.addEventListener('click', () => void copy(settings.exportSettings(), L.codeCopied));
      const copyLink = testid(button(L.copyLink, 'tgp-btn', ICONS.link), 'tgp-copy-link');
      copyLink.addEventListener('click', () => {
        const url = new URL(doc.location.href);
        url.searchParams.set(this.#urlParam(), settings.exportSettings());
        void copy(url.href, L.linkCopied);
      });
      const buttons = el('div', 'tgp-row');
      buttons.append(copyCode, copyLink);

      const form = el('form', 'tgp-group');
      const pasteLabel = el('label', 'tgp-axis');
      pasteLabel.htmlFor = pasteId;
      pasteLabel.append(el('span', '', L.pasteCode));
      const error = testid(el('p', 'tgp-error', L.codeInvalid), 'tgp-paste-error');
      error.id = `${pasteId}-error`;
      error.hidden = true;
      const apply = testid(button(L.applyCode), 'tgp-paste-apply');
      apply.type = 'submit';
      const row = el('div', 'tgp-color');
      row.append(paste, apply);
      form.append(pasteLabel, row, error);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const ok = settings.importSettings(paste.value.trim(), { persist: false });
        paste.setAttribute('aria-invalid', String(!ok));
        error.hidden = ok;
        if (ok) {
          paste.removeAttribute('aria-describedby');
          paste.value = '';
          say(L.codeApplied);
          // The preview bar appears on the next change; its first button takes the focus.
          queueMicrotask(() => queueMicrotask(() => preview?.querySelector('button')?.focus()));
        } else {
          paste.setAttribute('aria-describedby', error.id);
          paste.focus();
        }
      });
      share.body.append(buttons, form);
      root.append(share.details);

      // My looks: save under a name, apply, delete.
      const saved = section(L.looks);
      testid(saved.details, 'tgp-looks');
      const save = el('form', 'tgp-color');
      const name = testid(el('input', 'tgp-input'), 'tgp-look-name');
      Object.assign(name, { type: 'text', maxLength: 60, autocomplete: 'off' });
      name.setAttribute('aria-label', L.lookName);
      name.placeholder = L.lookName;
      const saveButton = testid(button(L.saveLook, 'tgp-btn tgp-primary'), 'tgp-look-save');
      saveButton.type = 'submit';
      save.append(name, saveButton);
      save.addEventListener('submit', (e) => {
        e.preventDefault();
        const value = name.value.trim();
        let ok: boolean;
        try {
          ok = settings.savePreset(value);
        } catch {
          name.setAttribute('aria-invalid', 'true');
          say(L.lookNameInvalid);
          return;
        }
        name.removeAttribute('aria-invalid');
        if (!ok) return say(L.looksFull);
        name.value = '';
        say(fill(L.lookSaved, value));
      });
      const ul = testid(el('ul', 'tgp-looks'), 'tgp-look-list');
      ul.setAttribute('aria-label', L.looks);
      saved.body.append(save, ul);
      root.append(saved.details);
      looks = { list: ul, key: '' };
    }

    const renderLooks = () => {
      if (!looks || !settings) return;
      const names = settings.listPresets().map((p) => p.name);
      const key = JSON.stringify(names);
      if (key === looks.key) return;
      looks.key = key;
      const focused = looks.list.contains(doc.activeElement);
      if (names.length === 0) {
        looks.list.replaceChildren(el('li', 'tgp-hint', L.noLooks));
      } else {
        looks.list.replaceChildren(
          ...names.map((preset, i) => {
            const li = el('li');
            li.append(el('span', '', preset));
            const apply = button(L.applyLook);
            apply.dataset['look'] = preset;
            apply.setAttribute('aria-label', `${L.applyLook}: ${preset}`);
            apply.addEventListener('click', () => {
              if (settings.applyPreset(preset)) say(fill(L.lookApplied, preset));
            });
            const del = iconButton(fill(L.deleteLook, preset), ICONS.trash);
            del.dataset['lookDelete'] = preset;
            del.addEventListener('click', () => {
              settings.deletePreset(preset);
              say(fill(L.lookDeleted, preset));
              // Focus the next look's delete button, or the name field when none is left.
              queueMicrotask(() =>
                queueMicrotask(() => {
                  const rest = looks!.list.querySelectorAll<HTMLButtonElement>('.tgp-icon');
                  (
                    rest[Math.min(i, rest.length - 1)] ??
                    root.querySelector('[data-testid="tgp-look-name"]')
                  )?.focus();
                }),
              );
            });
            li.append(apply, del);
            return li;
          }),
        );
      }
      if (focused && !looks.list.contains(doc.activeElement))
        looks.list.querySelector('button')?.focus();
    };

    root.append(status);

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
      brand?.show(color);
      this.style.setProperty('--tgp-brand', color);
      options?.();
      const axes = c.getAxes?.() ?? {};
      for (const [axis, control] of selects) control.value = axes[axis] ?? '';
      for (const [count, names] of counts) {
        const n = names.filter((a) => axes[a]).length;
        count.textContent = String(n);
        count.hidden = n === 0;
      }
      if (legible) legible.checked = axes.font === 'legible';
      if (nav) {
        nav.field.hidden = axes.nav !== 'custom';
        nav.show(c.getNavColor?.() ?? '#1f2937');
      }
      if (settings) {
        undo!.disabled = !settings.canUndo();
        redo!.disabled = !settings.canRedo();
        preview!.hidden = !settings.isPreviewing();
        renderLooks();
      }
    };

    this.replaceChildren(root);
    this.setAttribute('role', 'group');
    // The app's own aria-label wins; ours follows the locale.
    const label = this.getAttribute('aria-label');
    if (label === null || label === this.#autoLabel) {
      this.#autoLabel = L.settings;
      this.setAttribute('aria-label', L.settings);
    }
    this.#off = c.subscribe(render);
    render();
  }
}

// The styles target this tag name, so the element is only ever defined under it.
if (globalThis.customElements && !customElements.get(PICKER_TAG)) {
  customElements.define(PICKER_TAG, ThemePickerElement);
}
