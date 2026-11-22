/**
 * The course content in the other language. The dbt book is written in English and translated into French; the SQL Bootcamp
 * is written in French and translated into English (content/i18n/<language>/<document>.yaml, made with scripts/i18n/content.py).
 *
 * Each stored unit says where its source text is (a path in the source document) and the hash of that text. At request time
 * every string of a JSON response that is exactly a translated source text is replaced by its translation: the routes do not
 * need to know about languages, and shuffled options or reordered lists stay right. A translation whose source changed
 * (different hash) is ignored until it is translated again.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { config } from '../config.js';
import type { Lang } from '../i18n.js';

const hash = (s: string) => crypto.createHash('sha1').update(s, 'utf8').digest('hex').slice(0, 10);
const read = (f: string) => YAML.parse(fs.readFileSync(f, 'utf8'));
const content = (...p: string[]) => path.join(config.contentDir, ...p);

/** Follows `a/b/<id>/c` in a document: a key, a list index, or the id of an element of a list. */
function get(obj: any, p: string): unknown {
  for (const seg of p.split('/')) {
    if (Array.isArray(obj)) obj = /^\d+$/.test(seg) && !obj.some((x) => x && typeof x === 'object' && 'id' in x) ? obj[+seg] : obj.find((x) => x && String(x.id) === seg);
    else if (obj && typeof obj === 'object') obj = obj[seg];
    else return undefined;
    if (obj === undefined || obj === null) return undefined;
  }
  return obj;
}

function source(doc: string): unknown {
  switch (doc) {
    case '_plans': return { plans: read(content('plans.yaml')) };
    case '_skills': return { skills: read(content('skills.yaml')) };
    case '_cert': return read(content('certification.yaml'));
    case '_mock': return read(content('mock-exams.yaml'));
    case '_traps': return read(content('practice', 'traps.yaml'));
    case '_cheats': return read(content('practice', 'cheatsheets.yaml'));
    case '_sql': return read(content('practice', 'sql.yaml'));
    case '_sqlbc': return read(content('practice', 'sql-bootcamp.yaml'));
    case '_sqlbl': return read(content('practice', 'sql-bootcamp-labs.yaml'));
    default: {
      const f = fs.readdirSync(content('modules')).find((x) => x === `${doc}.yaml` || (/^sb\d+$/.test(doc) && x.startsWith(`${doc}-`)));
      return f ? read(content('modules', f)) : null;
    }
  }
}

interface Memory { memory: Map<string, string>; stamp: string; checked: number; stale: number }
const cache = new Map<Lang, Memory>();

function build(lang: Lang): Memory {
  const dir = content('i18n', lang);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort() : [];
  const stamp = files.map((f) => `${f}:${fs.statSync(path.join(dir, f)).mtimeMs}`).join('|');
  const prev = cache.get(lang);
  if (prev && prev.stamp === stamp) return prev;
  const memory = new Map<string, string>(); let stale = 0;
  for (const f of files) {
    const doc = f.slice(0, -5); const t = read(path.join(dir, f)); const src = source(doc);
    if (!t?.units || !src) continue;
    for (const [p, u] of Object.entries<{ h: string; t: string }>(t.units)) {
      const text = get(src, p);
      if (typeof text === 'string' && hash(text) === u.h) memory.set(text, u.t); else stale++;
    }
  }
  const m = { memory, stamp, checked: Date.now(), stale };
  cache.set(lang, m);
  return m;
}

/** The translations for a language (re-read when a file of content/i18n changed, at most every 2 seconds). */
export function memoryFor(lang: Lang): Map<string, string> {
  const c = cache.get(lang);
  if (c && Date.now() - c.checked < 2000) return c.memory;
  const m = build(lang); m.checked = Date.now();
  return m.memory;
}
export const staleCount = (lang: Lang) => cache.get(lang)?.stale ?? 0;

/** The text in the language of the request when a translation exists (else as written). */
export const contentT = (lang: Lang, s: string) => memoryFor(lang).get(s) ?? s;

const SKIP_KEYS = new Set(['blanks', 'answer', 'id', 'link', 'code', 'solution', 'check', 'starter', 'syntax', 'expected']);
/** Replaces, inside a JSON payload, every string that is a translated source text. */
export function translateDeep<T>(payload: T, lang: Lang): T {
  const mem = memoryFor(lang);
  if (!mem.size) return payload;
  const walk = (v: any): any => {
    if (typeof v === 'string') return v.length > 1 ? mem.get(v) ?? v : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') { const o: any = {}; for (const k of Object.keys(v)) o[k] = SKIP_KEYS.has(k) ? v[k] : walk(v[k]); return o; }
    return v;
  };
  return walk(payload);
}
