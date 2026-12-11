import {
  THEME_CONTRAST_LEVELS,
  THEME_VARIANTS,
  compileCss,
  resolveTheme,
  validateTheme,
  type ThemeContrast,
  type ThemeFromColorOptions,
  type ThemeIssue,
  type ThemeVariant,
} from '@themegraft/core';
import {
  CUSTOM_STYLE_ID,
  CUSTOM_THEME_ID,
  DEFAULT_BRAND_COLOR,
  createPersonalizer,
  normalizeColor,
  pickerController,
  themeCssFromColor,
  themeFromColor,
} from '@themegraft/core/personalize';
import { type ThemePickerElement } from '@themegraft/core/picker';
import { createSettings, type ThemeSettings } from '@themegraft/core/settings';
import {
  AXES,
  AXIS_NAMES,
  axisAttribute,
  createRuntime,
  type AxisDefinition,
  type AxisName,
  type ModePreference,
  type RuntimeState,
} from '@themegraft/core/runtime';
import { themeFromPixels, type ExtractResult } from '@themegraft/extract/palette';
import ember from '../../../themes/ember.json';
import enterprise from '../../../themes/enterprise.json';
import grove from '../../../themes/grove.json';
import midnight from '../../../themes/midnight.json';
import minimal from '../../../themes/minimal.json';
import prism from '../../../themes/prism.json';

// Picker order. Keep the ids in sync with vite.config.ts and the <link> tags in index.html.
const OFFICIAL: Record<string, unknown> = { minimal, enterprise, midnight, ember, prism, grove };
const THEMES = Object.keys(OFFICIAL);
// The edited theme is compiled under this id and applied as a scope on the gallery only.
const PREVIEW_ID = 'playground-preview';

// Must match the snippet options in vite.config.ts (the preview id is only ever used as a scope).
const runtime = createRuntime({
  themes: [...THEMES, CUSTOM_THEME_ID, PREVIEW_ID],
  defaultTheme: 'minimal',
  defaultMode: 'system',
});
// End-user personalization (ADR 0018): the drop-in picker drives the same runtime.
const personalizer = createPersonalizer(runtime);
document.querySelector<ThemePickerElement>('tg-theme-picker')!.controller = pickerController(
  runtime,
  personalizer,
  [...THEMES, CUSTOM_THEME_ID],
);

// Share codes, ?tg= links (previewed until kept), undo/redo and saved looks (ADR 0023).
const SHARE_PARAM = 'tg'; // also in the anti-flash snippet (vite.config.ts)
const settings = createSettings(runtime, personalizer, { urlParam: SHARE_PARAM });

const $ = <T extends Element>(selector: string) => document.querySelector(selector) as T;
const swatches = $<HTMLElement>('#swatches');
const modeButtons = document.querySelectorAll<HTMLButtonElement>('[data-mode]');
const state = $<HTMLElement>('[data-testid="state"]');
const gallery = $<HTMLElement>('#gallery');
const axesAttrs = $<HTMLElement>('[data-testid="axes-attrs"]');
const previewLabel = $<HTMLElement>('[data-testid="preview-label"]');
const previewCss = $<HTMLStyleElement>('#preview-css');
const editor = $<HTMLTextAreaElement>('#theme-json');
const validation = $<HTMLElement>('#validation');
const downloadButton = $<HTMLButtonElement>('#download-css');
const stopButton = $<HTMLButtonElement>('#stop-preview');
const cssOutput = $<HTMLElement>('#css-output');

let dirty = false;
let previewing = false;
let exported: { id: string; css: string } | undefined;

// --- Page theme and mode -------------------------------------------------------------------

const radios: HTMLInputElement[] = [];
function themeCard(id: string, name: string): HTMLLabelElement {
  const card = el('label', 'pg-swatch', '') as HTMLLabelElement;
  const radio = Object.assign(document.createElement('input'), {
    type: 'radio',
    name: 'theme',
    value: id,
  });
  const art = el('span', 'pg-swatch-art', '');
  art.setAttribute('aria-hidden', 'true');
  const dots = el('span', 'pg-swatch-dots', '');
  for (const role of ['primary', 'accent', 'success', 'danger']) {
    const dot = el('i', '', '');
    dot.style.setProperty('--c', `var(--tg-color-${role}, var(--tg-color-primary))`);
    dots.append(dot);
  }
  art.append(el('span', 'pg-swatch-aa', 'Aa'), dots);
  card.append(radio, art, el('span', 'pg-swatch-name', name));
  swatches.append(card);
  radios.push(radio);
  return card;
}
for (const id of THEMES) {
  const meta = (OFFICIAL[id] as { $extensions: { 'dev.themegraft': { name: string } } })
    .$extensions['dev.themegraft'];
  // Each card is a scope of its own theme (following the page mode), so it previews itself.
  const card = themeCard(id, meta.name);
  card.querySelector('input')!.addEventListener('change', () => runtime.setTheme(id));
  runtime.applyScope(card, id);
}
// "Custom": the theme generated from the brand colour (section below).
const customCard = themeCard(CUSTOM_THEME_ID, 'Custom');
customCard.classList.add('pg-swatch-custom');
customCard.querySelector('input')!.addEventListener('change', () => applyBrand());
for (const button of modeButtons) {
  button.addEventListener('click', () => runtime.setMode(button.dataset['mode'] as ModePreference));
}

// --- Customize parts (ADR 0021) -------------------------------------------------------------

// One segmented radio group per axis, generated from AXES so new axes show up by themselves.
// "Theme" (empty value) keeps what the theme defines.
const axisRadios: HTMLInputElement[] = [];
const axesRoot = $<HTMLElement>('#axes');
const navColor = Object.assign(document.createElement('input'), {
  type: 'color',
  value: personalizer.getNavColor() ?? '#1e293b',
});
navColor.dataset['testid'] = 'nav-color';
navColor.setAttribute('aria-label', 'Sidebar colour');
navColor.addEventListener('input', () => personalizer.setNavColor(navColor.value));
// Axes grouped for people; an axis missing here (a new one) lands in "Style".
const AXIS_GROUPS = {
  Accessibility: ['text', 'contrast', 'motion', 'focus', 'spacing', 'vision'],
  Style: ['density', 'radius', 'font', 'shadow', 'border'],
  Components: ['button', 'input', 'card', 'nav', 'badge', 'table'],
} as const;
const groupOf = (axis: AxisName) =>
  (Object.entries(AXIS_GROUPS).find(([, axes]) =>
    (axes as readonly string[]).includes(axis),
  )?.[0] ?? 'Style') as keyof typeof AXIS_GROUPS;
const groupRoots = Object.fromEntries(
  Object.keys(AXIS_GROUPS).map((name) => {
    const wrap = el('div', 'pg-axis-group', '');
    wrap.dataset['testid'] = `axis-group-${name.toLowerCase()}`;
    const list = el('div', 'pg-axes', '');
    wrap.append(el('h3', 'pg-group-title', name), list);
    axesRoot.append(wrap);
    return [name, list];
  }),
) as Record<keyof typeof AXIS_GROUPS, HTMLElement>;
const navColorRow = el('div', 'pg-color-row', '');
navColorRow.append(navColor, el('span', 'pg-note', 'Sidebar colour'));

for (const axis of AXIS_NAMES) {
  const def = AXES[axis] as AxisDefinition;
  const group = el('fieldset', 'pg-axis', '');
  group.append(el('legend', '', def.label));
  const options = el('div', 'pg-seg pg-seg-full', '');
  const choices: [string, string][] = [['', 'Theme'], ...Object.entries(def.values)];
  for (const [value, label] of choices) {
    const option = el('label', value ? '' : 'is-theme', '');
    const radio = Object.assign(document.createElement('input'), {
      type: 'radio',
      name: `axis-${axis}`,
      value,
    });
    radio.dataset['testid'] = `axis-${axis}-${value || 'theme'}`;
    radio.dataset['axis'] = axis;
    radio.addEventListener('change', () => {
      // The custom sidebar needs its colour variables; the personalizer sets them and the axis.
      if (axis === 'nav' && value === 'custom') personalizer.setNavColor(navColor.value);
      else runtime.setAxis(axis, (value || null) as never);
    });
    // An axis with a `system` value follows the operating system setting (ADR 0022).
    option.append(radio, def.system && value === 'system' ? 'Follow system' : label);
    options.append(option);
    axisRadios.push(radio);
  }
  group.append(options);
  // The sidebar colour only matters with the custom sidebar (ADR 0024).
  if (axis === 'nav') group.append(navColorRow);
  groupRoots[groupOf(axis)].append(group);
}
$<HTMLButtonElement>('[data-testid="axes-reset"]').addEventListener('click', () =>
  runtime.setAxes(Object.fromEntries(AXIS_NAMES.map((a) => [a, null]))),
);

function render({ theme, mode, resolvedMode, axes }: RuntimeState) {
  for (const radio of radios) radio.checked = radio.value === theme;
  for (const radio of axisRadios) {
    radio.checked = radio.value === (axes[radio.dataset['axis'] as AxisName] ?? '');
  }
  navColorRow.hidden = axes.nav !== 'custom';
  const attrs = [
    `data-tg-theme="${theme}"`,
    `data-tg-mode="${resolvedMode}"`,
    ...Object.entries(axes).map(([a, v]) => `${axisAttribute(a as AxisName)}="${v}"`),
  ];
  axesAttrs.textContent = `<html\n  ${attrs.join('\n  ')}>`;
  for (const button of modeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset['mode'] === mode));
  }
  state.textContent = `${theme} / ${mode} / ${resolvedMode}`;
  if (!previewing) previewLabel.textContent = `Page theme: ${theme}`;
  queueSwatches();
}
runtime.subscribe(render);
// The editor follows the page theme (picked here or in <tg-theme-picker>) while it has no edits.
let shown = '';
const follow = () => {
  const key = `${runtime.getTheme()} ${personalizer.getColor() ?? ''}`;
  if (dirty || key === shown) return;
  shown = key;
  loadSelectedTheme();
};
runtime.subscribe(follow);
personalizer.subscribe(follow);

// --- Theme editor --------------------------------------------------------------------------

function el(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text; // never innerHTML: messages may echo pasted JSON
  return node;
}

function showIssues(title: string, ok: boolean, errors: ThemeIssue[], warnings: ThemeIssue[]) {
  const list = el('ul', 'issues', '');
  for (const [kind, issues] of [
    ['Error', errors],
    ['Warning', warnings],
  ] as const) {
    for (const issue of issues) {
      const item = el('li', `issue issue-${kind.toLowerCase()}`, '');
      item.append(
        el('span', `pg-badge ${kind === 'Error' ? 'pg-badge-danger' : ''}`, kind),
        ' ',
        el('code', '', issue.code),
        issue.path ? ' at ' : '',
        issue.path ? el('code', '', issue.path) : '',
        ` ${issue.message}`,
      );
      list.append(item);
    }
  }
  validation.replaceChildren(el('p', ok ? 'status status-ok' : 'status status-error', title));
  if (list.childElementCount > 0) validation.append(list);
}

function setExport(next: { id: string; css: string } | undefined) {
  exported = next;
  downloadButton.disabled = !next;
  cssOutput.textContent = next?.css ?? '';
}

function stopPreview() {
  previewing = false;
  runtime.removeScope(gallery);
  previewCss.textContent = '';
  stopButton.disabled = true;
  previewLabel.textContent = `Page theme: ${runtime.getTheme()}`;
  queueSwatches();
}

/** Validates the editor text; when valid, compiles it for export and (optionally) the preview. */
function update(preview: boolean) {
  let input: unknown;
  try {
    input = JSON.parse(editor.value);
  } catch (error) {
    editor.setAttribute('aria-invalid', 'true');
    showIssues(`Not valid JSON: ${(error as Error).message}`, false, [], []);
    setExport(undefined);
    stopPreview();
    return;
  }
  const options = { themes: Object.values(OFFICIAL) };
  const result = validateTheme(input, options);
  if (!result.ok) {
    editor.setAttribute('aria-invalid', 'true');
    const n = result.errors.length;
    showIssues(
      `${n} error${n === 1 ? '' : 's'}: fix them to preview.`,
      false,
      result.errors,
      result.warnings,
    );
    setExport(undefined);
    stopPreview();
    return;
  }
  editor.removeAttribute('aria-invalid');
  const resolved = resolveTheme(result.theme, options);
  setExport({ id: resolved.id, css: compileCss(resolved) });
  if (preview) {
    previewCss.textContent = compileCss({ ...resolved, id: PREVIEW_ID });
    runtime.applyScope(gallery, PREVIEW_ID);
    previewing = true;
    stopButton.disabled = false;
    previewLabel.textContent = `Editor preview: ${resolved.id}`;
    queueSwatches();
  }
  showIssues(
    `Valid theme "${resolved.id}"${preview ? ', previewing on the gallery' : ''}.`,
    true,
    [],
    result.warnings,
  );
}

function loadSelectedTheme() {
  const id = runtime.getTheme();
  const theme =
    OFFICIAL[id] ?? themeFromColor(personalizer.getColor() ?? DEFAULT_BRAND_COLOR, brandOptions());
  editor.value = JSON.stringify(theme, null, 2);
  dirty = false;
  stopPreview();
  update(false);
}

let timer: ReturnType<typeof setTimeout> | undefined;
editor.addEventListener('input', () => {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(() => update(true), 250);
});
$<HTMLButtonElement>('#load-theme').addEventListener('click', loadSelectedTheme);
stopButton.addEventListener('click', stopPreview);
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}
downloadButton.addEventListener('click', () => {
  if (exported) download(`${exported.id}.css`, exported.css, 'text/css');
});
// The demo forms only show field states.
for (const form of gallery.querySelectorAll('form')) {
  form.addEventListener('submit', (event) => event.preventDefault());
}

// --- Generate from image or website -------------------------------------------------------

const result = $<HTMLElement>('#generate-result');
const dropzone = $<HTMLLabelElement>('#generate .dropzone');
const imageInput = $<HTMLInputElement>('#image-input');
const urlForm = $<HTMLFormElement>('#url-form');
const urlInput = $<HTMLInputElement>('#url-input');
const urlSubmit = $<HTMLButtonElement>('#url-submit');
const KEY_ROLES = ['background', 'surface', 'foreground', 'primary', 'danger'];
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function busy(message: string) {
  result.setAttribute('aria-busy', 'true');
  result.replaceChildren(el('p', 'status status-busy', message));
}

function showGenerateError(message: string, extra?: Node) {
  result.removeAttribute('aria-busy');
  result.replaceChildren(el('p', 'status status-error', message));
  if (extra) result.append(extra);
}

/** Opens the generated theme in the editor (live preview) and shows its report. */
function showGenerated({ theme, report }: Pick<ExtractResult, 'theme' | 'report'>) {
  const meta = theme.$extensions['dev.themegraft'];
  const mode = meta.defaultMode ?? 'light';
  editor.value = JSON.stringify(theme, null, 2);
  dirty = true;
  update(true);

  const chips = el('ul', 'key-colors', '');
  chips.setAttribute('aria-label', `Key colours (${mode} mode)`);
  for (const role of KEY_ROLES) {
    const value = String(
      report.tokens.find((t) => t.path === `color.${role}` && t.mode === mode)?.value,
    );
    const chip = el('li', 'key-color', '');
    const dot = el('span', 'key-dot', '');
    dot.style.background = value;
    chip.append(dot, el('span', 'key-name', role), el('code', 'key-value', value));
    chips.append(chip);
  }
  const weak = report.tokens.filter((t) => t.confidence < 0.5).length;
  const facts = el('ul', 'facts', '');
  facts.append(
    el('li', '', `Measured: ${report.measuredModes.join(' and ') || 'nothing'} (the rest derived)`),
    el('li', '', `${weak} of ${report.tokens.length} values from the base theme or derived`),
    el('li', '', `${report.contrastAdjustments.length} contrast fix(es) · ${report.ai.note}`),
  );
  const fixes = el('ul', 'issues', '');
  for (const a of report.contrastAdjustments) {
    const item = el('li', 'issue', '');
    item.append(
      el('code', '', a.token),
      ` ${a.mode}: ${a.from} → ${a.to} (${a.ratioBefore} → ${a.ratioAfter}:1 on `,
      el('code', '', a.against),
      ')',
    );
    fixes.append(item);
  }

  const table = document.createElement('table');
  table.className = 'report-table';
  const head = table.createTHead().insertRow();
  for (const h of ['Token', 'Mode', 'Value', 'Source', 'Confidence']) {
    head.append(Object.assign(document.createElement('th'), { scope: 'col', textContent: h }));
  }
  const body = table.createTBody();
  for (const t of report.tokens) {
    const row = body.insertRow();
    for (const cell of [
      t.path,
      t.mode ?? '',
      JSON.stringify(t.value),
      t.source,
      t.confidence.toFixed(2),
    ]) {
      row.insertCell().textContent = cell;
    }
  }
  const details = el('details', 'report-details', '');
  details.append(el('summary', '', 'Full report'), el('div', 'report-scroll', ''));
  details.lastElementChild!.append(table);

  const actions = el('div', 'pg-actions', '');
  const jsonButton = el('button', 'pg-btn pg-btn-sm', 'Download JSON') as HTMLButtonElement;
  jsonButton.type = 'button';
  jsonButton.dataset['testid'] = 'download-generated-json';
  jsonButton.addEventListener('click', () =>
    download(`${meta.id}.json`, `${JSON.stringify(theme, null, 2)}\n`, 'application/json'),
  );
  const cssButton = el('button', 'pg-btn pg-btn-sm', 'Download CSS') as HTMLButtonElement;
  cssButton.type = 'button';
  cssButton.dataset['testid'] = 'download-generated-css';
  cssButton.addEventListener('click', () =>
    download(`${meta.id}.css`, compileCss(resolveTheme(theme)), 'text/css'),
  );
  actions.append(jsonButton, cssButton);

  result.removeAttribute('aria-busy');
  result.replaceChildren(
    el('p', 'status status-ok', `Generated "${meta.name}", previewing on the gallery.`),
    el('p', 'pg-note', `Key colours, ${mode} mode`),
    chips,
    facts,
  );
  if (fixes.childElementCount) result.append(fixes);
  result.append(details, actions);
}

async function fromImage(file: File) {
  if (file.size > MAX_IMAGE_BYTES) return showGenerateError('Image is larger than 20 MB.');
  busy(`Reading ${file.name}…`);
  try {
    const bitmap = await createImageBitmap(file);
    // The palette samples at most 256 px a side; 1024 keeps small UI details.
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = Object.assign(document.createElement('canvas'), {
      width: Math.max(1, Math.round(bitmap.width * scale)),
      height: Math.max(1, Math.round(bitmap.height * scale)),
    });
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false; // keep flat UI colours exact
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const name = file.name.replace(/\.[a-z0-9]+$/i, '') || 'Extracted';
    showGenerated(themeFromPixels(data, canvas.width, canvas.height, { name, ref: file.name }));
  } catch {
    showGenerateError(`Cannot read "${file.name}" as an image.`);
  }
}

imageInput.addEventListener('change', () => {
  const file = imageInput.files?.[0];
  if (file) void fromImage(file);
  imageInput.value = '';
});
dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('is-dragging');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('is-dragging');
  const file = event.dataTransfer?.files[0];
  if (file) void fromImage(file);
});

urlForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  if (!/^https?:\/\/\S+$/i.test(url)) {
    urlInput.setAttribute('aria-invalid', 'true');
    return showGenerateError('Enter a full http:// or https:// address.');
  }
  urlInput.removeAttribute('aria-invalid');
  urlSubmit.disabled = true;
  busy(`Reading ${url} in a headless browser…`);
  try {
    const res = await fetch('./api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url, dark: $<HTMLInputElement>('#url-dark').checked }),
    }).catch(() => undefined);
    if (!res || !res.headers.get('content-type')?.includes('application/json')) {
      // Static build: no server to open pages.
      const hint = el('p', 'pg-note', 'Run ');
      hint.append(
        el('code', '', 'pnpm --filter playground dev'),
        ' to read websites here, or use the command line: ',
        el('code', '', `npx themegraft extract ${url} -o theme.json`),
        '.',
      );
      return showGenerateError('Reading websites needs the local playground server.', hint);
    }
    const body = (await res.json()) as ExtractResult & { error?: string };
    if (!res.ok) return showGenerateError(body.error ?? `The server answered ${res.status}.`);
    showGenerated(body);
  } finally {
    urlSubmit.disabled = false;
  }
});

// --- Brand colour and generator options (ADR 0018, 0024) -----------------------------------

const brandForm = $<HTMLFormElement>('#brand-form');
const brandColor = $<HTMLInputElement>('#brand-color');
const brandHex = $<HTMLInputElement>('#brand-hex');
const brandContrast = $<HTMLSelectElement>('#brand-contrast');
const brandSaturation = $<HTMLInputElement>('#brand-saturation');
const brandSaturationOut = $<HTMLOutputElement>('#brand-saturation-out');
const brandNeutralOn = $<HTMLInputElement>('#brand-neutral-on');
const brandNeutral = $<HTMLInputElement>('#brand-neutral');
const variantGroup = $<HTMLElement>('#brand-variant');
const OPTIONS_KEY = 'pg:brand-options';

for (const variant of THEME_VARIANTS) {
  const option = el('label', '', variant[0]!.toUpperCase() + variant.slice(1));
  const radio = Object.assign(document.createElement('input'), {
    type: 'radio',
    name: 'brand-variant',
    value: variant,
    checked: variant === THEME_VARIANTS[0],
  });
  radio.dataset['testid'] = `brand-variant-${variant}`;
  option.prepend(radio);
  variantGroup.append(option);
}
for (const option of brandContrast.options) {
  if (!(option.value in THEME_CONTRAST_LEVELS)) option.remove();
}

/** The generator options chosen in the panel; defaults are left out. */
function brandOptions(): ThemeFromColorOptions {
  const options: ThemeFromColorOptions = {};
  const variant = variantGroup.querySelector<HTMLInputElement>(':checked')?.value as ThemeVariant;
  if (variant && variant !== THEME_VARIANTS[0]) options.variant = variant;
  if (brandContrast.value !== 'standard') options.contrast = brandContrast.value as ThemeContrast;
  const saturation = Number(brandSaturation.value);
  if (saturation !== 1) options.saturation = saturation;
  if (brandNeutralOn.checked) options.neutral = brandNeutral.value;
  return options;
}

/** Generates the custom theme from the panel's colour and options, and switches to it. */
function applyBrand() {
  const color = normalizeColor(brandHex.value);
  brandHex.toggleAttribute('aria-invalid', !color);
  if (!color) return;
  const options = brandOptions();
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
  } catch {
    // Blocked storage: the options still apply for this page.
  }
  personalizer.setColor(color); // stores the colour, injects the default CSS, selects "custom"
  injectBrandOptions();
}

/** The personalizer generates with default options; re-inject with the panel's options. */
function injectBrandOptions() {
  const color = personalizer.getColor();
  const options = brandOptions();
  const style = document.getElementById(CUSTOM_STYLE_ID);
  if (!color || !style || Object.keys(options).length === 0) return;
  style.textContent = themeCssFromColor(color, { ...options, id: CUSTOM_THEME_ID });
}

function syncBrandInputs() {
  const color = personalizer.getColor() ?? DEFAULT_BRAND_COLOR;
  brandColor.value = color;
  brandHex.value = color.toUpperCase();
  brandHex.removeAttribute('aria-invalid');
  customCard.style.setProperty('--brand', color);
  brandSaturationOut.value = `${Number(brandSaturation.value).toFixed(1)}×`;
  brandNeutral.disabled = !brandNeutralOn.checked;
}

// Restore the options of the last session.
try {
  const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') as ThemeFromColorOptions;
  const variant = variantGroup.querySelector<HTMLInputElement>(`[value="${saved.variant}"]`);
  if (variant) variant.checked = true;
  if (saved.contrast && saved.contrast in THEME_CONTRAST_LEVELS) {
    brandContrast.value = saved.contrast;
  }
  if (typeof saved.saturation === 'number') brandSaturation.value = String(saved.saturation);
  if (saved.neutral && normalizeColor(saved.neutral)) {
    brandNeutralOn.checked = true;
    brandNeutral.value = normalizeColor(saved.neutral)!;
  }
} catch {
  // Unreadable options: start from the defaults.
}
syncBrandInputs();
injectBrandOptions();
personalizer.subscribe(() => {
  injectBrandOptions();
  syncBrandInputs();
});

let brandTimer: ReturnType<typeof setTimeout> | undefined;
const applySoon = () => {
  syncBrandInputs();
  clearTimeout(brandTimer);
  brandTimer = setTimeout(() => {
    applyBrand();
    // The editor shows the generated theme while it has no edits.
    if (!dirty) loadSelectedTheme();
  }, 120);
};
brandColor.addEventListener('input', () => {
  brandHex.value = brandColor.value.toUpperCase();
  applySoon();
});
brandForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const color = normalizeColor(brandHex.value);
  if (color) brandColor.value = color;
  applyBrand();
  if (!dirty) loadSelectedTheme();
});
brandForm.addEventListener('change', (event) => {
  if (event.target !== brandHex && event.target !== brandColor) applySoon();
});
brandSaturation.addEventListener('input', () => syncBrandInputs());

// --- Colour swatches (read live from the preview) -----------------------------------------

const SWATCH_GROUPS: [string, string[]][] = [
  [
    'Surfaces',
    ['background', 'surface', 'surface2', 'surface3', 'muted', 'border', 'inverseSurface'],
  ],
  ['Text', ['foreground', 'text2', 'text3', 'mutedForeground', 'inverseForeground']],
  ['Brand', ['primary', 'primaryForeground', 'accent', 'secondaryFill', 'focusRing']],
  [
    'Status',
    [
      'info',
      'infoSubtle',
      'success',
      'successSubtle',
      'warning',
      'warningSubtle',
      'danger',
      'dangerSubtle',
    ],
  ],
  ['Chart', Array.from({ length: 8 }, (_, i) => `chart.${i + 1}`)],
];
const cssVar = (token: string) =>
  `--tg-color-${token.replace(/\./g, '-').replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
const swatchValues: [string, HTMLElement][] = [];
const swatchRoot = $<HTMLElement>('#color-swatches');
for (const [title, tokens] of SWATCH_GROUPS) {
  const group = el('div', 'swatch-group', '');
  const list = el('ul', 'swatch-list', '');
  for (const token of tokens) {
    const item = el('li', 'swatch-item', '');
    const chip = el('i', 'swatch-chip', '');
    chip.style.background = `var(${cssVar(token)}, transparent)`;
    const value = el('code', '', '');
    item.append(chip, el('span', '', token), value);
    item.title = cssVar(token);
    list.append(item);
    swatchValues.push([cssVar(token), value]);
  }
  group.append(el('h4', '', title), list);
  swatchRoot.append(group);
}
let swatchFrame = 0;
function queueSwatches() {
  cancelAnimationFrame(swatchFrame);
  swatchFrame = requestAnimationFrame(() => {
    const style = getComputedStyle(gallery);
    for (const [name, node] of swatchValues) {
      node.textContent = style.getPropertyValue(name).trim() || '—';
    }
  });
}

// --- Preview: section tabs, demo widgets ---------------------------------------------------

const stagePane = $<HTMLElement>('.pg-stage-pane');
const tabLinks = [...document.querySelectorAll<HTMLAnchorElement>('.pg-tabs a')];
const sections = tabLinks.map((a) => $<HTMLElement>(a.hash));
const narrowQuery = matchMedia('(max-width: 1023.98px)');
// The current section is the last one whose top has passed under the stage bar.
let tabFrame = 0;
const markTab = () => {
  cancelAnimationFrame(tabFrame);
  tabFrame = requestAnimationFrame(() => {
    let current = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= 120) current = i;
    });
    tabLinks.forEach((a, i) => a.setAttribute('aria-current', String(i === current)));
  });
};
stagePane.addEventListener('scroll', markTab, { passive: true });
addEventListener('scroll', markTab, { passive: true });

// Tabs: roving tabindex with arrow keys (WAI-ARIA tabs pattern).
for (const tabs of gallery.querySelectorAll<HTMLElement>('[data-tabs]')) {
  const list = [...tabs.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (tab: HTMLButtonElement) => {
    for (const t of list) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      tabs.querySelector<HTMLElement>(`#${t.getAttribute('aria-controls')}`)!.hidden = !on;
    }
  };
  for (const tab of list) {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = list[(list.indexOf(tab) + step + list.length) % list.length]!;
      select(next);
      next.focus();
    });
  }
}
const dialog = gallery.querySelector<HTMLDialogElement>('dialog')!;
gallery.querySelector('[data-open-dialog]')!.addEventListener('click', () => dialog.showModal());
for (const range of gallery.querySelectorAll<HTMLInputElement>('[data-range]')) {
  const out = range.parentElement!.querySelector('output')!;
  range.addEventListener('input', () => (out.value = `${range.value}%`));
}

// --- Panel: copy, reset, skip link, drawer on narrow screens -------------------------------

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  button.addEventListener('click', async () => {
    const text = document.getElementById(button.dataset['copy']!)!.textContent ?? '';
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Press ⌘C';
      getSelection()?.selectAllChildren(document.getElementById(button.dataset['copy']!)!);
    }
    setTimeout(() => (button.textContent = 'Copy'), 1500);
  });
}

$<HTMLButtonElement>('[data-testid="reset-all"]').addEventListener('click', () => {
  personalizer.setNavColor(null);
  runtime.resetAxes();
  runtime.setAxes(Object.fromEntries(AXIS_NAMES.map((a) => [a, null])));
  runtime.setTheme('minimal');
  runtime.setMode('system');
  variantGroup.querySelector<HTMLInputElement>('input')!.checked = true;
  brandContrast.value = 'standard';
  brandSaturation.value = '1';
  brandNeutralOn.checked = false;
  try {
    localStorage.removeItem(OPTIONS_KEY);
  } catch {
    // Nothing stored.
  }
  syncBrandInputs();
  loadSelectedTheme();
  result.replaceChildren(el('p', 'pg-note', 'No theme generated yet.'));
});

// Opening a section by its anchor (the skip link, #editor, #generate) unfolds it.
function revealHash() {
  const target = location.hash && document.querySelector(location.hash);
  if (target instanceof HTMLDetailsElement) {
    target.open = true;
    openPanel();
    target.scrollIntoView({ block: 'start' });
  }
}
addEventListener('hashchange', revealHash);
revealHash();

const panel = $<HTMLElement>('#controls');
const fab = $<HTMLButtonElement>('[data-open-panel]');
const scrim = $<HTMLElement>('.pg-scrim');
const narrow = narrowQuery;
function openPanel() {
  if (!narrow.matches || panel.classList.contains('is-open')) return;
  panel.classList.add('is-open');
  scrim.hidden = false;
  fab.setAttribute('aria-expanded', 'true');
  panel.querySelector<HTMLElement>('summary')?.focus();
}
function closePanel() {
  if (!panel.classList.contains('is-open')) return;
  panel.classList.remove('is-open');
  scrim.hidden = true;
  fab.setAttribute('aria-expanded', 'false');
  fab.focus();
}
fab.addEventListener('click', openPanel);
for (const node of document.querySelectorAll('[data-close-panel]')) {
  node.addEventListener('click', closePanel);
}
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePanel();
});
narrow.addEventListener('change', () => {
  if (!narrow.matches) closePanel();
});

// --- Share and save (ADR 0023) ------------------------------------------------------------

const shareCode = $<HTMLElement>('#share-code');
const importForm = $<HTMLFormElement>('#import-form');
const importCode = $<HTMLInputElement>('#import-code');
const importStatus = $<HTMLElement>('#import-status');
const presetForm = $<HTMLFormElement>('#preset-form');
const presetName = $<HTMLInputElement>('#preset-name');
const presetStatus = $<HTMLElement>('#preset-status');
const presetList = $<HTMLElement>('#presets');
const sharedPreview = $<HTMLElement>('[data-testid="shared-preview"]');
const undoButton = $<HTMLButtonElement>('[data-testid="undo"]');
const redoButton = $<HTMLButtonElement>('[data-testid="redo"]');
// The look the page had before a shared link previewed another one.
const beforeLink: ThemeSettings | null = settings.isPreviewing() ? null : settings.snapshot();

const shareLink = () => {
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.set(SHARE_PARAM, settings.exportSettings());
  return url.href;
};
function renderPresets() {
  presetList.replaceChildren(
    ...settings.listPresets().map(({ name }) => {
      const item = el('li', '', '');
      const apply = el('button', 'pg-btn pg-btn-sm', 'Apply') as HTMLButtonElement;
      apply.type = 'button';
      apply.setAttribute('aria-label', `Apply ${name}`);
      apply.addEventListener('click', () => settings.applyPreset(name));
      const remove = el('button', 'pg-btn pg-btn-sm pg-btn-ghost', 'Delete') as HTMLButtonElement;
      remove.type = 'button';
      remove.setAttribute('aria-label', `Delete ${name}`);
      remove.addEventListener('click', () => {
        settings.deletePreset(name);
        renderPresets();
      });
      item.append(el('span', '', name), apply, remove);
      return item;
    }),
  );
  if (!presetList.childElementCount) {
    presetList.append(el('li', 'pg-note', 'No saved looks yet.'));
  }
}
function renderSettings() {
  shareCode.textContent = settings.exportSettings();
  undoButton.disabled = !settings.canUndo();
  redoButton.disabled = !settings.canRedo();
  sharedPreview.hidden = !settings.isPreviewing();
}
settings.subscribe(() => {
  renderSettings();
  renderPresets();
});
renderSettings();
renderPresets();
if (settings.isPreviewing()) {
  const share = $<HTMLDetailsElement>('#share');
  share.open = true;
}

$<HTMLButtonElement>('[data-testid="shared-keep"]').addEventListener('click', () => {
  settings.commit();
  renderSettings();
});
$<HTMLButtonElement>('[data-testid="shared-discard"]').addEventListener('click', () => {
  // Back to what was stored before the link: reload without the parameter.
  const url = new URL(location.href);
  url.searchParams.delete(SHARE_PARAM);
  if (beforeLink) settings.restore(beforeLink);
  else location.replace(url.href);
});
$<HTMLButtonElement>('[data-testid="copy-link"]').addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  try {
    await navigator.clipboard.writeText(shareLink());
    button.textContent = 'Link copied';
  } catch {
    importStatus.textContent = shareLink();
    button.textContent = 'Copy failed: link shown below';
  }
  setTimeout(() => (button.textContent = 'Copy link'), 1500);
});
importForm.addEventListener('submit', (event) => {
  event.preventDefault();
  let ok: boolean;
  try {
    ok = settings.importSettings(importCode.value.trim());
  } catch {
    ok = false; // a valid code naming an unknown theme or preset
  }
  importCode.toggleAttribute('aria-invalid', !ok);
  importStatus.textContent = ok
    ? 'Look applied.'
    : 'That is not a ThemeGraft settings code (tg1.…).';
  if (ok) {
    importCode.value = '';
    if (!dirty) loadSelectedTheme();
  }
});
presetForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = presetName.value.trim();
  if (!name) {
    presetName.setAttribute('aria-invalid', 'true');
    presetStatus.textContent = 'Give the look a name.';
    return;
  }
  presetName.removeAttribute('aria-invalid');
  const saved = settings.savePreset(name);
  presetStatus.textContent = saved ? `Saved "${name}".` : 'Storage is full: delete a look first.';
  if (saved) presetName.value = '';
  renderPresets();
});
undoButton.addEventListener('click', () => settings.undo());
redoButton.addEventListener('click', () => settings.redo());
addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
  // Text fields keep their own undo.
  if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  if (event.shiftKey) settings.redo();
  else settings.undo();
});

render({
  theme: runtime.getTheme(),
  mode: runtime.getMode(),
  resolvedMode: runtime.getResolvedMode(),
  axes: runtime.getAxes(),
});
follow();
