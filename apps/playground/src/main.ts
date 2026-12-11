import { compileCss, resolveTheme, validateTheme, type ThemeIssue } from '@themegraft/core';
import {
  CUSTOM_THEME_ID,
  DEFAULT_BRAND_COLOR,
  createPersonalizer,
  pickerController,
  themeFromColor,
} from '@themegraft/core/personalize';
import { type ThemePickerElement } from '@themegraft/core/picker';
import {
  AXES,
  AXIS_NAMES,
  axisAttribute,
  createRuntime,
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

const $ = <T extends Element>(selector: string) => document.querySelector(selector) as T;
const swatches = $<HTMLElement>('#swatches');
const modeButtons = document.querySelectorAll<HTMLButtonElement>('[data-mode]');
const state = $<HTMLElement>('[data-testid="state"]');
const gallery = $<HTMLElement>('#gallery');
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
for (const id of THEMES) {
  const meta = (OFFICIAL[id] as { $extensions: { 'dev.themegraft': { name: string } } })
    .$extensions['dev.themegraft'];
  // Each card is a scope of its own theme (following the page mode), so it previews itself.
  const card = el('label', 'swatch', '');
  const radio = Object.assign(document.createElement('input'), {
    type: 'radio',
    name: 'theme',
    value: id,
  });
  radio.addEventListener('change', () => runtime.setTheme(id));
  const preview = el('span', 'swatch-preview', '');
  preview.setAttribute('aria-hidden', 'true');
  const chips = el('span', 'swatch-chips', '');
  for (const role of ['primary', 'accent', 'foreground', 'muted']) {
    chips.append(el('i', `chip chip-${role}`, ''));
  }
  preview.append(el('span', 'swatch-aa', 'Aa'), chips, el('span', 'swatch-bar', ''));
  card.append(radio, preview, el('span', 'swatch-name', meta.name));
  swatches.append(card);
  runtime.applyScope(card, id);
  radios.push(radio);
}
for (const button of modeButtons) {
  button.addEventListener('click', () => runtime.setMode(button.dataset['mode'] as ModePreference));
}

// --- Customize parts (ADR 0021) -------------------------------------------------------------

// One radio group per axis; "Theme" (empty value) keeps what the theme defines.
const axisRadios: HTMLInputElement[] = [];
const axesRoot = $<HTMLElement>('#axes');
for (const axis of AXIS_NAMES) {
  const group = el('fieldset', 'axis', '');
  group.append(el('legend', '', AXES[axis].label));
  const options = el('div', 'axis-options', '');
  const choices: [string, string][] = [['', 'Theme'], ...Object.entries(AXES[axis].values)];
  for (const [value, label] of choices) {
    const option = el('label', value ? 'axis-option' : 'axis-option is-theme', '');
    const radio = Object.assign(document.createElement('input'), {
      type: 'radio',
      name: `axis-${axis}`,
      value,
    });
    radio.dataset['testid'] = `axis-${axis}-${value || 'theme'}`;
    radio.dataset['axis'] = axis;
    radio.addEventListener('change', () => runtime.setAxis(axis, (value || null) as never));
    option.append(radio, label);
    options.append(option);
    axisRadios.push(radio);
  }
  group.append(options);
  axesRoot.append(group);
}
$<HTMLButtonElement>('[data-testid="axes-reset"]').addEventListener('click', () =>
  runtime.setAxes(Object.fromEntries(AXIS_NAMES.map((a) => [a, null]))),
);
const axesAttrs = $<HTMLElement>('[data-testid="axes-attrs"]');

function render({ theme, mode, resolvedMode, axes }: RuntimeState) {
  for (const radio of radios) radio.checked = radio.value === theme;
  for (const radio of axisRadios) {
    radio.checked = radio.value === (axes[radio.dataset['axis'] as AxisName] ?? '');
  }
  const attrs = Object.entries(axes).map(([a, v]) => `${axisAttribute(a as AxisName)}="${v}"`);
  axesAttrs.textContent = attrs.length
    ? `<html ${attrs.join(' ')}>`
    : 'No part customized: everything follows the theme.';
  for (const button of modeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset['mode'] === mode));
  }
  state.textContent = `${theme} / ${mode} / ${resolvedMode}`;
  if (!previewing) previewLabel.textContent = `Page theme: ${theme}`;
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
        el('span', `badge ${kind === 'Error' ? 'badge-danger' : ''}`, kind),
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
  const theme = OFFICIAL[id] ?? themeFromColor(personalizer.getColor() ?? DEFAULT_BRAND_COLOR);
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
// The demo form only shows field states.
$<HTMLFormElement>('form').addEventListener('submit', (event) => event.preventDefault());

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
  const facts = el('ul', 'facts small', '');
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

  const actions = el('div', 'actions', '');
  const jsonButton = el('button', 'btn btn-sm', 'Download JSON') as HTMLButtonElement;
  jsonButton.type = 'button';
  jsonButton.dataset['testid'] = 'download-generated-json';
  jsonButton.addEventListener('click', () =>
    download(`${meta.id}.json`, `${JSON.stringify(theme, null, 2)}\n`, 'application/json'),
  );
  const cssButton = el('button', 'btn btn-sm', 'Download CSS') as HTMLButtonElement;
  cssButton.type = 'button';
  cssButton.dataset['testid'] = 'download-generated-css';
  cssButton.addEventListener('click', () =>
    download(`${meta.id}.css`, compileCss(resolveTheme(theme)), 'text/css'),
  );
  actions.append(jsonButton, cssButton);

  result.removeAttribute('aria-busy');
  result.replaceChildren(
    el('p', 'status status-ok', `Generated "${meta.name}", previewing on the gallery.`),
    el('p', 'muted small', `Key colours, ${mode} mode`),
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
      const hint = el('p', 'muted small', 'Run ');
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

render({
  theme: runtime.getTheme(),
  mode: runtime.getMode(),
  resolvedMode: runtime.getResolvedMode(),
  axes: runtime.getAxes(),
});
follow();
