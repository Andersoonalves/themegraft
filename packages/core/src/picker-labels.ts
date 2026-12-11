// Text of `<tg-theme-picker>` (ADR 0025): English defaults built from the axis metadata, a full
// Brazilian Portuguese pack, and a deep merge for an app's own (partial) labels.
import { AXES, type AxisGroup, type AxisName, type AxisValue } from './axes.js';
import type { ThemeContrast, ThemeVariant } from './brand.js';
import type { ModePreference } from './types.js';

export type AxisLabels = {
  [A in AxisName]: { label: string; values: Record<AxisValue<A>, string> };
};

/** Every string the picker shows or announces. `{name}` is replaced where it appears. */
export interface PickerLabels {
  /** `aria-label` of the whole picker. */
  settings: string;
  theme: string;
  /** Name of the generated theme card. */
  custom: string;
  /** Display names by theme id; an id left out is title-cased (`high-contrast` → High Contrast). */
  themeNames: Record<string, string>;
  appearance: string;
  modes: Record<ModePreference, string>;
  brand: string;
  brandPicker: string;
  brandHint: string;
  brandInvalid: string;
  brandOptions: string;
  neutral: string;
  neutralPicker: string;
  /** Shown when no neutral colour is set (the neutrals follow the brand). */
  neutralAuto: string;
  neutralClear: string;
  contrast: string;
  contrasts: Record<ThemeContrast, string>;
  variant: string;
  variants: Record<ThemeVariant, string>;
  saturation: string;
  customize: string;
  groups: Record<AxisGroup, string>;
  /** First option of every axis: keep what the theme defines. */
  themeValue: string;
  /** Label of the `system` value of axes that follow an OS setting (motion, contrast). */
  followSystem: string;
  axes: AxisLabels;
  /** Accessibility shortcut for `font: legible`. */
  legibleFont: string;
  navColor: string;
  navPicker: string;
  resetAxes: string;
  undo: string;
  redo: string;
  resetAll: string;
  resetDone: string;
  previewing: string;
  keep: string;
  discard: string;
  kept: string;
  discarded: string;
  share: string;
  copyCode: string;
  copyLink: string;
  pasteCode: string;
  pastePlaceholder: string;
  applyCode: string;
  codeCopied: string;
  linkCopied: string;
  /** Clipboard blocked: the code is left selected in the field. */
  copyFailed: string;
  codeInvalid: string;
  codeApplied: string;
  looks: string;
  lookName: string;
  saveLook: string;
  applyLook: string;
  deleteLook: string;
  noLooks: string;
  lookSaved: string;
  lookApplied: string;
  lookDeleted: string;
  looksFull: string;
  lookNameInvalid: string;
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
/** What `labels` takes: any subset, at any depth. */
export type PickerLabelsInput = DeepPartial<PickerLabels>;

/** Locales built in; anything else falls back to English. */
export const PICKER_LOCALES = ['en', 'pt-BR'] as const;
export type PickerLocale = (typeof PICKER_LOCALES)[number];

const axisLabels = Object.fromEntries(
  Object.entries(AXES).map(([axis, def]) => [axis, { label: def.label, values: def.values }]),
) as unknown as AxisLabels;

export const EN_LABELS: PickerLabels = {
  settings: 'Theme settings',
  theme: 'Theme',
  custom: 'Custom',
  themeNames: {},
  appearance: 'Appearance',
  modes: { light: 'Light', dark: 'Dark', system: 'System' },
  brand: 'Brand colour',
  brandPicker: 'Brand colour picker',
  brandHint: 'Text colours adjust automatically to stay readable (WCAG AA).',
  brandInvalid: 'Use a hex colour such as #6D5EFC.',
  brandOptions: 'Colour options',
  neutral: 'Neutral tint',
  neutralPicker: 'Neutral tint picker',
  neutralAuto: 'From the brand',
  neutralClear: 'Clear',
  contrast: 'Text contrast',
  contrasts: { standard: 'Standard (AA)', medium: 'Medium', high: 'High (AAA)' },
  variant: 'Style',
  variants: { tonal: 'Tonal', vibrant: 'Vibrant', neutral: 'Neutral', mono: 'Mono' },
  saturation: 'Saturation',
  customize: 'Customize',
  groups: { accessibility: 'Accessibility', style: 'Style', components: 'Components' },
  themeValue: 'Theme',
  followSystem: 'Follow system',
  axes: axisLabels,
  legibleFont: 'Extra-legible font',
  navColor: 'Sidebar colour',
  navPicker: 'Sidebar colour picker',
  resetAxes: 'Reset to theme',
  undo: 'Undo',
  redo: 'Redo',
  resetAll: 'Reset all',
  resetDone: 'Everything is back to the defaults.',
  previewing: 'You are previewing a shared look.',
  keep: 'Keep this',
  discard: 'Discard',
  kept: 'Look kept.',
  discarded: 'Preview discarded.',
  share: 'Share',
  copyCode: 'Copy code',
  copyLink: 'Copy link',
  pasteCode: 'Paste a code',
  pastePlaceholder: 'tg1.…',
  applyCode: 'Preview',
  codeCopied: 'Code copied.',
  linkCopied: 'Link copied.',
  copyFailed: 'Could not copy. The code is selected in the field: copy it with Ctrl+C or ⌘C.',
  codeInvalid: 'That is not a ThemeGraft code. Codes start with tg1.',
  codeApplied: 'Previewing the pasted look.',
  looks: 'My looks',
  lookName: 'Name',
  saveLook: 'Save',
  applyLook: 'Apply',
  deleteLook: 'Delete {name}',
  noLooks: 'No saved looks yet.',
  lookSaved: 'Saved “{name}”.',
  lookApplied: 'Applied “{name}”.',
  lookDeleted: 'Deleted “{name}”.',
  looksFull: 'No room for another look: delete one first.',
  lookNameInvalid: 'Give the look a name (up to 60 characters).',
};

export const PT_BR_LABELS: PickerLabels = {
  settings: 'Configurações de tema',
  theme: 'Tema',
  custom: 'Personalizado',
  themeNames: {},
  appearance: 'Aparência',
  modes: { light: 'Claro', dark: 'Escuro', system: 'Sistema' },
  brand: 'Cor da marca',
  brandPicker: 'Seletor da cor da marca',
  brandHint: 'As cores do texto se ajustam sozinhas para continuar legíveis (WCAG AA).',
  brandInvalid: 'Use uma cor hexadecimal, como #6D5EFC.',
  brandOptions: 'Opções de cor',
  neutral: 'Tom dos neutros',
  neutralPicker: 'Seletor do tom dos neutros',
  neutralAuto: 'Da marca',
  neutralClear: 'Limpar',
  contrast: 'Contraste do texto',
  contrasts: { standard: 'Padrão (AA)', medium: 'Médio', high: 'Alto (AAA)' },
  variant: 'Estilo',
  variants: { tonal: 'Tonal', vibrant: 'Vibrante', neutral: 'Neutro', mono: 'Mono' },
  saturation: 'Saturação',
  customize: 'Personalizar',
  groups: { accessibility: 'Acessibilidade', style: 'Estilo', components: 'Componentes' },
  themeValue: 'Do tema',
  followSystem: 'Seguir sistema',
  axes: {
    density: {
      label: 'Densidade',
      values: { compact: 'Compacta', comfortable: 'Confortável', spacious: 'Espaçosa' },
    },
    radius: {
      label: 'Cantos',
      values: { sharp: 'Retos', subtle: 'Sutis', rounded: 'Arredondados', round: 'Bem redondos' },
    },
    text: {
      label: 'Tamanho do texto',
      values: { sm: 'Pequeno', md: 'Médio', lg: 'Grande', xl: 'Extra grande' },
    },
    font: {
      label: 'Fonte',
      values: {
        system: 'Do sistema',
        serif: 'Serifada',
        editorial: 'Editorial',
        mono: 'Monoespaçada',
        legible: 'Legível',
      },
    },
    spacing: { label: 'Espaçamento do texto', values: { normal: 'Normal', relaxed: 'Amplo' } },
    shadow: { label: 'Sombras', values: { none: 'Nenhuma', soft: 'Suaves', strong: 'Fortes' } },
    border: { label: 'Bordas', values: { none: 'Nenhuma', hairline: 'Finas', strong: 'Fortes' } },
    focus: { label: 'Anel de foco', values: { subtle: 'Sutil', ring: 'Anel', bold: 'Forte' } },
    motion: {
      label: 'Movimento',
      values: { full: 'Completo', reduced: 'Reduzido', none: 'Nenhum', system: 'Sistema' },
    },
    button: {
      label: 'Botões',
      values: { rounded: 'Arredondados', pill: 'Pílula', square: 'Quadrados', caps: 'Maiúsculas' },
    },
    input: {
      label: 'Campos',
      values: { outlined: 'Contornados', filled: 'Preenchidos', underlined: 'Sublinhados' },
    },
    card: {
      label: 'Cartões',
      values: { bordered: 'Com borda', flat: 'Planos', elevated: 'Elevados', glass: 'Vidro' },
    },
    nav: {
      label: 'Menu lateral',
      values: {
        surface: 'Superfície',
        tinted: 'Tingido',
        inverse: 'Invertido',
        brand: 'Da marca',
        custom: 'Cor personalizada',
      },
    },
    badge: {
      label: 'Selos',
      values: { pill: 'Pílula', rounded: 'Arredondados', caps: 'Maiúsculas' },
    },
    table: {
      label: 'Tabelas',
      values: { plain: 'Simples', headed: 'Com cabeçalho', striped: 'Listradas' },
    },
    vision: {
      label: 'Visão de cores',
      values: {
        default: 'Padrão',
        'protan-deutan': 'Segura para vermelho-verde (protan/deutan)',
        tritan: 'Segura para azul-amarelo (tritan)',
      },
    },
    contrast: {
      label: 'Contraste',
      values: { standard: 'Padrão', more: 'Mais', system: 'Sistema' },
    },
  },
  legibleFont: 'Fonte extralegível',
  navColor: 'Cor do menu lateral',
  navPicker: 'Seletor da cor do menu lateral',
  resetAxes: 'Voltar ao tema',
  undo: 'Desfazer',
  redo: 'Refazer',
  resetAll: 'Restaurar tudo',
  resetDone: 'Tudo voltou ao padrão.',
  previewing: 'Você está vendo uma prévia de um visual compartilhado.',
  keep: 'Ficar com este',
  discard: 'Descartar',
  kept: 'Visual mantido.',
  discarded: 'Prévia descartada.',
  share: 'Compartilhar',
  copyCode: 'Copiar código',
  copyLink: 'Copiar link',
  pasteCode: 'Colar um código',
  pastePlaceholder: 'tg1.…',
  applyCode: 'Ver prévia',
  codeCopied: 'Código copiado.',
  linkCopied: 'Link copiado.',
  copyFailed: 'Não deu para copiar. O código está selecionado no campo: copie com Ctrl+C ou ⌘C.',
  codeInvalid: 'Isso não é um código do ThemeGraft. Os códigos começam com tg1.',
  codeApplied: 'Prévia do visual colado.',
  looks: 'Meus visuais',
  lookName: 'Nome',
  saveLook: 'Salvar',
  applyLook: 'Aplicar',
  deleteLook: 'Apagar {name}',
  noLooks: 'Nenhum visual salvo ainda.',
  lookSaved: '“{name}” salvo.',
  lookApplied: '“{name}” aplicado.',
  lookDeleted: '“{name}” apagado.',
  looksFull: 'Não cabe mais um visual: apague um antes.',
  lookNameInvalid: 'Dê um nome ao visual (até 60 caracteres).',
};

const PACKS: Record<PickerLocale, PickerLabels> = { en: EN_LABELS, 'pt-BR': PT_BR_LABELS };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function merge<T>(base: T, over: unknown): T {
  if (!isObject(over) || !isObject(base)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (typeof value === 'string') out[key] = value;
    else if (isObject(value)) out[key] = merge(out[key] ?? {}, value);
  }
  return out as T;
}

/**
 * The labels for `locale` (`en`, `pt-BR`; `pt` and `pt-*` map to `pt-BR`; anything else is
 * English) with each `labels` layer merged on top, in order. Only string values are taken.
 */
export function pickerLabels(
  locale?: string | null,
  ...labels: (PickerLabelsInput | undefined)[]
): PickerLabels {
  const pack = /^pt(-|$)/i.test(locale ?? '') ? PACKS['pt-BR'] : PACKS.en;
  return labels.reduce<PickerLabels>((acc, layer) => merge(acc, layer), pack);
}
