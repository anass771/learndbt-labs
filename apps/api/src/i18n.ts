/**
 * Texts written by the API for the learner (today's mission, recommendations, the comparison of a wrong SQL result…),
 * in the language of the request: the `x-lang` header of the browser, else the language of the account.
 * The key is the English text; `{0}`, `{1}` are filled with the arguments. Technical terms stay in English.
 */
import { FR } from './i18n-fr.js';

export type Lang = 'en' | 'fr';
export const toLang = (v: unknown): Lang => (v === 'fr' ? 'fr' : 'en');

export type T = (key: string, ...args: (string | number)[]) => string;
export function makeT(lang: Lang): T {
  return (key, ...args) => {
    const s = lang === 'fr' ? FR[key] ?? key : key;
    return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => (args[+i] === undefined ? m : String(args[+i]))) : s;
  };
}
/** `P(n, '{0} row', '{0} rows')`: the singular for 1 (and 0 in French). */
export const makeP = (lang: Lang, T: T) => (n: number, one: string, other: string) => T(lang === 'fr' ? (n < 2 ? one : other) : n === 1 ? one : other, n);
