import {
  CUSTOM_STYLE_ID,
  MAX_SETTINGS_CODE_LENGTH,
  MODE_ATTRIBUTE,
  SETTINGS_CODE_PREFIX,
  STORAGE_KEYS,
  THEME_ATTRIBUTE,
  THEME_ID_PATTERN,
} from './constants.js';
import { AXES, AXIS_NAMES, sanitizeAxes, type AxisSelection } from './axes.js';
import type { ModePreference } from './types.js';

export interface AntiFlashOptions {
  /** Same values as `createRuntime`, so the first paint matches what the runtime applies. */
  defaultTheme: string;
  defaultMode?: ModePreference;
  themes?: readonly string[];
  storageKeys?: { theme: string; mode: string; axes?: string };
  /**
   * Also paints the theme the user generated from a brand colour (ADR 0018), stored by
   * `createPersonalizer`. `true` reads `tg:brand`; give `{ storageKey }` when it is customised.
   */
  customTheme?: boolean | { storageKey: string };
  /**
   * Also paints the custom sidebar colour (`nav: custom`, ADR 0024) stored by
   * `createPersonalizer`: `true` reads `tg:nav`; give `{ storageKey }` when it is customised.
   * Only `--tg-nav-custom-*` variables holding hex colours are set. Pair it with `axes: true`.
   */
  navColor?: boolean | { storageKey: string };
  /**
   * Also sets the customization axes (ADR 0021) stored by the runtime (`tg:axes`, or
   * `storageKeys.axes`) as `data-tg-<axis>` on `<html>`. Give the same `defaultAxes` as the
   * runtime. Load `@themegraft/core/axes.css` in `<head>` for a flash-free first paint.
   */
  axes?: boolean;
  defaultAxes?: AxisSelection;
  /**
   * Also reads a shared settings code from this query parameter (`?tg=tg1.…`, ADR 0023) and
   * paints its theme, mode and axes over the stored ones, like `createSettings({ urlParam })`
   * does after load. Its brand colour is applied by the script (not before first paint).
   */
  urlParam?: string;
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
  const nav = options.navColor;
  const navKey = nav === true ? STORAGE_KEYS.nav : nav ? nav.storageKey : undefined;
  const paintNav = navKey
    ? `;try{r=JSON.parse(localStorage.getItem(${js(navKey)}));r=r&&r.vars;if(r&&typeof r==="object")` +
      `for(var n in r)if(/^--tg-nav-custom-[a-z-]+$/.test(n)&&/^#[0-9a-f]{3,8}$/i.test(r[n]))d.style.setProperty(n,r[n])}catch(e){}`
    : '';
  // Known presets per axis, so a stored value can only ever be one of them.
  const known = Object.fromEntries(AXIS_NAMES.map((a) => [a, Object.keys(AXES[a].values)]));
  const url = options.urlParam;
  // Same checks as decodeSettings: prefix, length, alphabet, then each field on its own.
  const readUrl = url
    ? `try{r=new URLSearchParams(location.search).get(${js(url)});` +
      `if(r&&r.length<=${MAX_SETTINGS_CODE_LENGTH}&&r.slice(0,4)==="${SETTINGS_CODE_PREFIX}"&&/^[A-Za-z0-9_-]*$/.test(r.slice(4))){` +
      `r=JSON.parse(atob(r.slice(4).replace(/-/g,"+").replace(/_/g,"/")));if(r&&typeof r==="object"){` +
      `if(typeof r.theme==="string"&&(T?T.indexOf(r.theme)>=0:${THEME_ID_PATTERN}.test(r.theme)))t=r.theme;` +
      `if(r.mode==="light"||r.mode==="dark"||r.mode==="system")m=r.mode;` +
      `if(r.axes&&typeof r.axes==="object")U=r.axes}}}catch(e){}`
    : '';
  const paintAxes = options.axes
    ? `;var A=${js(known)},D=${js(sanitizeAxes(options.defaultAxes ?? {}))},S={};` +
      `try{S=JSON.parse(localStorage.getItem(${js(keys.axes ?? STORAGE_KEYS.axes)}))}catch(e){}` +
      `if(!S||typeof S!=="object")S={};` +
      (url ? `if(U){S=U;D={}}` : '') +
      `for(var a in A){var v=a in S?S[a]:D[a];if(v&&A[a].indexOf(v)>=0)d.setAttribute("data-tg-"+a,v)}`
    : '';
  const args = [
    js([keys.theme, keys.mode]),
    js(options.defaultTheme),
    js(mode),
    js(options.themes ?? null),
  ].join(',');
  return (
    `(function(k,t,m,T){var d=document.documentElement,r${url ? ',U' : ''};` +
    `try{r=localStorage.getItem(k[0]);if(r&&(T?T.indexOf(r)>=0:${THEME_ID_PATTERN}.test(r)))t=r;` +
    `r=localStorage.getItem(k[1]);if(r==="light"||r==="dark"||r==="system")m=r}catch(e){}` +
    readUrl +
    `if(m==="system")m=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";` +
    `d.setAttribute("${THEME_ATTRIBUTE}",t);d.setAttribute("${MODE_ATTRIBUTE}",m)${paintAxes}${paintCustom}${paintNav}})(${args});`
  );
}
