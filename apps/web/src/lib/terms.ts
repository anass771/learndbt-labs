/**
 * The technical terms of the glossary, found again in the lessons: the first time a term appears in a piece of text it is
 * underlined, and the pointer resting on it opens a short definition (see components/TermCard.tsx).
 */
import { useEffect, useState } from 'react';
import { api } from './api';

export interface GlossaryTerm { id: string; en: string; fr: string; chapter: number; module: string | null; def: { en: string; fr: string } | null; chip?: string }

let cache: Promise<GlossaryTerm[]> | null = null;
export function loadTerms(): Promise<GlossaryTerm[]> {
  if (!cache) cache = api<{ terms: GlossaryTerm[] }>('/glossary').then((r) => r.terms).catch(() => { cache = null; return []; });
  return cache;
}
let loaded: GlossaryTerm[] | null = null;
export function useTerms(): GlossaryTerm[] | null {
  const [terms, set] = useState<GlossaryTerm[] | null>(loaded);
  useEffect(() => { let alive = true; if (!loaded) loadTerms().then((t) => { loaded = t; if (alive) set(t); }); return () => { alive = false; }; }, []);
  return terms;
}

/** All-lowercase single words that are real vocabulary of the course: these are underlined anywhere. */
const STRONG_SINGLES = new Set(['model', 'seed', 'snapshots', 'macro', 'materialization', 'incremental', 'idempotent', 'lineage', 'deduplication', 'backfill', 'microbatch', 'upsert', 'manifest', 'artifact', 'upstream', 'downstream', 'grain', 'refactoring', 'exposure', 'materialized view', 'hook', 'adapters']);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

export interface Matcher {
  strong: RegExp | null; strongCase: RegExp | null; weak: RegExp | null;
  byKey: Map<string, GlossaryTerm>;
  /** Terms that are also recognised when an inline `code` span contains exactly them (SQL keywords such as `WHERE`). */
  exact: Map<string, GlossaryTerm>;
}

/** Spellings of a term that count as the same word: the plural and the singular. */
const forms = (en: string) => {
  const f = new Set([en]);
  if (/^[A-Za-z][A-Za-z -]*[a-z]$/.test(en)) { if (en.endsWith('s') && en.length > 4) f.add(en.slice(0, -1)); else f.add(en + 's'); }
  return [...f];
};

export function buildMatcher(terms: GlossaryTerm[]): Matcher {
  const byKey = new Map<string, GlossaryTerm>();
  const exact = new Map<string, GlossaryTerm>();
  const groups: Record<'strong' | 'strongCase' | 'weak', string[]> = { strong: [], strongCase: [], weak: [] };
  for (const t of terms) {
    if (!t.def) continue;
    const multi = /\s/.test(t.en) || /[/-]/.test(t.en);
    const cased = /[A-Z]/.test(t.en);
    const kind = cased ? 'strongCase' : multi || STRONG_SINGLES.has(t.en) ? 'strong' : 'weak';
    for (const f of forms(t.en)) { groups[kind].push(esc(f)); byKey.set(kind === 'strongCase' ? f : f.toLowerCase(), t); }
    if (kind !== 'weak') for (const v of [t.en, t.en.toLowerCase(), t.en.toUpperCase()]) exact.set(v, t);
  }
  const build = (a: string[], flags: string) => (a.length ? new RegExp(`(?<![\\w/-])(?:${[...new Set(a)].sort((x, y) => y.length - x.length).join('|')})(?![\\w-])`, flags) : null);
  return { strong: build(groups.strong, 'gi'), strongCase: build(groups.strongCase, 'g'), weak: build(groups.weak, 'gi'), byKey, exact };
}

const SKIP = 'pre, code, kbd, a, h1, h2, h3, h4, h5, h6, th, button, textarea, input, svg, script, style, .term, .md-island, .sql-cell, .callout-title, .hl-pop';
const EMPHASIS = 'strong, b, em, i';

/** Underlines the first occurrence of every glossary term inside `root` (headings, code and links are left alone). */
export function markTerms(root: HTMLElement, m: Matcher) {
  root.querySelectorAll('.term').forEach((s) => s.replaceWith(document.createTextNode(s.textContent ?? '')));
  root.normalize();
  const seen = new Set<string>();
  const nodes: Text[] = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && !n.parentElement.closest(SKIP) && /[A-Za-z]{2}/.test((n as Text).data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n as Text);
  for (const node of nodes) {
    const bold = !!node.parentElement?.closest(EMPHASIS);
    const hits: { s: number; e: number; t: GlossaryTerm }[] = [];
    const scan = (re: RegExp | null, lower: boolean) => {
      if (!re) return;
      re.lastIndex = 0;
      for (let x = re.exec(node.data); x; x = re.exec(node.data)) {
        const t = m.byKey.get(lower ? x[0].toLowerCase() : x[0]);
        if (t && !seen.has(t.id) && !hits.some((h) => x!.index < h.e && x!.index + x![0].length > h.s)) hits.push({ s: x.index, e: x.index + x[0].length, t });
      }
    };
    scan(m.strongCase, false); scan(m.strong, true); if (bold) scan(m.weak, true);
    if (!hits.length) continue;
    hits.sort((a, b) => a.s - b.s);
    // One underline per term and text: keep the first hit of each term in this node.
    const keep = hits.filter((h, i) => hits.findIndex((o) => o.t.id === h.t.id) === i);
    if (!keep.length) continue;
    const frag = document.createDocumentFragment(); let pos = 0;
    for (const h of keep) {
      seen.add(h.t.id);
      if (h.s > pos) frag.append(node.data.slice(pos, h.s));
      const span = document.createElement('span');
      span.className = 'term'; span.tabIndex = 0; span.dataset.term = h.t.id; span.textContent = node.data.slice(h.s, h.e);
      frag.append(span); pos = h.e;
    }
    if (pos < node.data.length) frag.append(node.data.slice(pos));
    node.replaceWith(frag);
  }
  // An inline `code` span that is exactly a keyword (`WHERE`, `INNER JOIN`) is underlined too.
  root.querySelectorAll('code').forEach((code) => {
    if (code.closest('pre, a, h1, h2, h3, h4, h5, h6, th, .md-island, .sql-cell, .term, .hl-pop')) return;
    const text = (code.textContent ?? '').trim();
    const t = m.exact.get(text) ?? m.exact.get(text.toUpperCase());
    if (!t || seen.has(t.id)) return;
    seen.add(t.id);
    const span = document.createElement('span');
    span.className = 'term'; span.tabIndex = 0; span.dataset.term = t.id;
    code.replaceWith(span); span.append(code);
  });
}
