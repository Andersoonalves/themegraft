import {
  CUSTOM_STYLE_ID,
  MODE_ATTRIBUTE,
  STORAGE_KEYS,
  THEME_ATTRIBUTE,
  THEME_ID_PATTERN,
} from './constants.js';
import type { ModePreference } from './types.js';

export interface AntiFlashOptions {
  /** Same values as `createRuntime`, so the first paint matches what the runtime applies. */
  defaultTheme: string;
  defaultMode?: ModePreference;
  themes?: readonly string[];
  storageKeys?: { theme: string; mode: string };
  /**
   * Also paints the theme the user generated from a brand colour (ADR 0018), stored by
   * `createPersonalizer`. `true` reads `tg:brand`; give `{ storageKey }` when it is customised.
   */
  customTheme?: boolean | { storageKey: string };
}

// JSON is valid JS; escape "<" so the value can never close the surrounding <script>.
const js = (v: unknown): string => JSON.stringify(v).replace(/</g, '\\u003c');

/**
 * Inline script (ADR 0009) for `<head>`: reads the stored choice and the system preference and
 * sets `data-tg-theme` / `data-tg-mode` on `<html>` before first paint. Wrap it in `<script>`.
 * The output is stable for the same options, so a CSP hash can be computed once.
 */
export function antiFlashSnippet(options: AntiFlashOptions): string {
  if (!THEME_ID_PATTERN.test(options.defaultTheme)) {
    throw new Error(`Invalid default theme id "${options.defaultTheme}".`);
  }
  const mode = options.defaultMode ?? 'system';
  if (!['light', 'dark', 'system'].includes(mode)) {
    throw new Error(`Invalid default mode "${String(mode)}"; use light, dark or system.`);
  }
  const keys = options.storageKeys ?? STORAGE_KEYS;
  const custom = options.customTheme;
  const brandKey = custom === true ? STORAGE_KEYS.brand : custom ? custom.storageKey : undefined;
  // The stored CSS is ThemeGraft's own output; textContent keeps it out of the HTML parser.
  const paintCustom = brandKey
    ? `;try{r=JSON.parse(localStorage.getItem(${js(brandKey)}));if(r&&typeof r.css==="string"){` +
      `var s=document.createElement("style");s.id="${CUSTOM_STYLE_ID}";s.textContent=r.css;document.head.appendChild(s)}}catch(e){}`
    : '';
  const args = [
    js([keys.theme, keys.mode]),
    js(options.defaultTheme),
    js(mode),
    js(options.themes ?? null),
  ].join(',');
  return (
    `(function(k,t,m,T){var d=document.documentElement,r;` +
    `try{r=localStorage.getItem(k[0]);if(r&&(T?T.indexOf(r)>=0:${THEME_ID_PATTERN}.test(r)))t=r;` +
    `r=localStorage.getItem(k[1]);if(r==="light"||r==="dark"||r==="system")m=r}catch(e){}` +
    `if(m==="system")m=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";` +
    `d.setAttribute("${THEME_ATTRIBUTE}",t);d.setAttribute("${MODE_ATTRIBUTE}",m)${paintCustom}})(${args});`
  );
}
