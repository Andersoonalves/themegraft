import { compileCss, resolveTheme, validateTheme, type ThemeIssue } from '@themegraft/core';
import { createRuntime, type ModePreference, type RuntimeState } from '@themegraft/core/runtime';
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
  themes: [...THEMES, PREVIEW_ID],
  defaultTheme: 'minimal',
  defaultMode: 'system',
});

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
  radio.addEventListener('change', () => {
    runtime.setTheme(id);
    if (!dirty) loadSelectedTheme();
  });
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

function render({ theme, mode, resolvedMode }: RuntimeState) {
  for (const radio of radios) radio.checked = radio.value === theme;
  for (const button of modeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset['mode'] === mode));
  }
  state.textContent = `${theme} / ${mode} / ${resolvedMode}`;
  if (!previewing) previewLabel.textContent = `Page theme: ${theme}`;
}
runtime.subscribe(render);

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
  editor.value = JSON.stringify(OFFICIAL[runtime.getTheme()], null, 2);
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
downloadButton.addEventListener('click', () => {
  if (!exported) return;
  const url = URL.createObjectURL(new Blob([exported.css], { type: 'text/css' }));
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `${exported.id}.css`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
});
// The demo form only shows field states.
$<HTMLFormElement>('form').addEventListener('submit', (event) => event.preventDefault());

render({
  theme: runtime.getTheme(),
  mode: runtime.getMode(),
  resolvedMode: runtime.getResolvedMode(),
});
loadSelectedTheme();
