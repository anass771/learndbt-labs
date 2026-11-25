/**
 * Interface language (English or French).
 *
 * `t('English text')` returns the text in the current language. The key is the English text itself, so the code
 * stays readable; the French text is in ./fr.ts. A missing key falls back to English. `{0}`, `{1}`… are filled
 * with the extra arguments: t('Step {0} of {1}', i, n).
 *
 * Technical terms (dbt, model, source, CI/CD, SELECT…) are never translated: they stay as they are inside the
 * French sentences. Changing the language reloads the page, so `t` is a plain function (also usable in constants
 * evaluated when a module loads).
 */
import { FR } from './fr';

export type Locale = 'en' | 'fr';
const KEY = 'ldl-locale';
const PENDING = 'ldl-locale-pending';

const read = (k: string, s: Storage | undefined) => { try { return s?.getItem(k) ?? null; } catch { return null; } };
const write = (k: string, v: string, s: Storage | undefined) => { try { s?.setItem(k, v); } catch { /* private mode */ } };

/** `?lang=fr` / `?lang=en` in the address: the language of a shared or indexed link (one URL per language for search engines). */
function fromUrl(): Locale | null {
  if (typeof location === 'undefined') return null;
  const l = new URLSearchParams(location.search).get('lang');
  return l === 'fr' || l === 'en' ? l : null;
}

function initial(): Locale {
  const url = fromUrl();
  if (url) { write(KEY, url, typeof localStorage === 'undefined' ? undefined : localStorage); return url; }
  const stored = read(KEY, typeof localStorage === 'undefined' ? undefined : localStorage);
  if (stored === 'fr' || stored === 'en') return stored;
  return typeof navigator !== 'undefined' && /^fr\b/i.test(navigator.language) ? 'fr' : 'en';
}

let current: Locale = initial();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLocale = () => current;

/**
 * Switches the language and reloads the page (texts come from `t()` and from the API, and some are computed when a
 * module loads). `pickedLoggedOut`: the visitor chose it before signing in; it is saved to the account at login.
 */
export function setLocale(l: Locale, opts: { pickedLoggedOut?: boolean } = {}) {
  if (opts.pickedLoggedOut) write(PENDING, '1', typeof sessionStorage === 'undefined' ? undefined : sessionStorage);
  if (l === current) return;
  current = l;
  write(KEY, l, typeof localStorage === 'undefined' ? undefined : localStorage);
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  if (typeof location !== 'undefined') {
    // keep a ?lang= of the address in step, or the reload would switch back
    const u = new URL(location.href);
    if (u.searchParams.has('lang')) { u.searchParams.set('lang', l); history.replaceState(history.state, '', u); }
    location.reload();
  }
}
export const takePendingPick = () => {
  const s = typeof sessionStorage === 'undefined' ? undefined : sessionStorage;
  const v = read(PENDING, s) === '1';
  if (v) { try { s?.removeItem(PENDING); } catch { /* ignore */ } }
  return v;
};

const missing = new Set<string>();
export function t(key: string, ...args: (string | number)[]): string {
  let s = key;
  if (current === 'fr') {
    const fr = FR[key];
    if (fr !== undefined) s = fr;
    else if (import.meta.env?.DEV && !missing.has(key) && /[A-Za-z]{3}/.test(key)) { missing.add(key); console.debug(`[i18n] missing French text: ${JSON.stringify(key)}`); }
  }
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[+i] === undefined ? m : String(args[+i]))) : s;
}

/** Plural: `tn(n, '{0} lesson', '{0} lessons')`. French uses the singular for 0 and 1. */
export const tn = (n: number, one: string, other: string) => t(current === 'fr' ? (n < 2 ? one : other) : (n === 1 ? one : other), n);

/** The language tag for dates and numbers. */
export const dateLocale = () => (current === 'fr' ? 'fr-FR' : 'en-GB');
