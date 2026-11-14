/**
 * Practice and reference material generated from the book (content/practice/*.yaml, see scripts/book/extras.py):
 * exam traps, the English–French glossary and the cheat sheets.
 * Also the spaced-repetition scheduler of the flashcards (Leitner boxes).
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { config } from '../config.js';
import type { Db } from '../db.js';
import { loadQuestions, solution, toPublic } from './quiz.js';
import { makeT, type Lang } from '../i18n.js';

export interface Trap { id: string; kind: 'top' | 'chapter'; topic: string; chapter: number; module: string; lesson?: string; lesson_title?: string; title: string; body: string; where?: string }
export interface Term { en: string; fr: string; chapter: number; module: string | null }
export interface Sheet { id: string; title: string; body: string }
const cache = new Map<string, { mtime: number; data: any }>();
function load<T>(name: string, fallback: T): T {
  const file = path.join(config.contentDir, 'practice', `${name}.yaml`);
  let mtime = 0;
  try { mtime = fs.statSync(file).mtimeMs; } catch { return fallback; }
  const hit = cache.get(file);
  if (hit && hit.mtime === mtime) return hit.data;
  const data = YAML.parse(fs.readFileSync(file, 'utf8')) ?? fallback;
  cache.set(file, { mtime, data });
  return data;
}

export const traps = () => load<{ topics: { id: string; label: string }[]; traps: Trap[] }>('traps', { topics: [], traps: [] });
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export interface TermWithDefinition extends Term { id: string; def: { en: string; fr: string } | null; chip?: string }
/** The glossary of the book (names in English and French) with the short definitions written for the platform. */
export function glossary(): TermWithDefinition[] {
  const defs = load<{ terms: Record<string, { en: string; fr: string }> }>('definitions', { terms: {} }).terms;
  const book = load<{ terms: Term[] }>('glossary', { terms: [] }).terms.map((t) => ({ ...t, id: slug(t.en), def: defs[t.en] ?? null }));
  // The terms of the SQL Bootcamp, in their own file (with their definitions).
  const sql = load<{ terms: (Term & { def: { en: string; fr: string }; chip?: string })[] }>('glossary-sql', { terms: [] }).terms.map((t) => ({ ...t, id: slug(t.en) }));
  return [...book, ...sql].sort((a, b) => a.en.localeCompare(b.en, 'en', { sensitivity: 'base' }));
}
export const cheatsheets = () => load<{ sheets: Sheet[] }>('cheatsheets', { sheets: [] }).sheets;

// ── Flashcards ────────────────────────────────────────────────────
/** Days until the next review, per Leitner box: a known card moves up one box, a missed card goes back to box 1. */
export const INTERVALS = [0, 1, 3, 7, 21, 60];
export const NEW_PER_DAY = 15;
export type Deck = 'traps' | 'missed' | 'terms';
export const DECKS: Deck[] = ['traps', 'missed', 'terms'];

const day = (offset = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };

/** Every card of the selected decks, in the order new cards are introduced (chapters the learner studied first). */
function deckCards(db: Db, userId: number, decks: Deck[]): string[] {
  const studied = new Set(db.all(
    "SELECT DISTINCT l.module_id FROM user_progress p JOIN lessons l ON l.id = p.item_id WHERE p.user_id = ? AND p.item_type = 'lesson'", userId,
  ).map((r) => r.module_id as string));
  const first = <T extends { module?: string | null }>(xs: T[]) => [...xs.filter((x) => x.module && studied.has(x.module)), ...xs.filter((x) => !x.module || !studied.has(x.module))];
  const out: string[] = [];
  if (decks.includes('missed')) {
    out.push(...db.all('SELECT question_id FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL ORDER BY last_seen_at DESC', userId).map((r) => `q:${r.question_id}`));
  }
  if (decks.includes('traps')) out.push(...first(traps().traps.filter((t) => t.kind === 'top')).map((t) => `trap:${t.id}`));
  if (decks.includes('terms')) out.push(...first(glossary()).map((t) => `term:${slug(t.en)}`));
  return out;
}

/** The front and back of a card, or null when its source no longer exists. */
export function cardContent(db: Db, id: string, lang: Lang = 'en') {
  const T = makeT(lang);
  const [kind, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  if (kind === 'trap') {
    const t = traps().traps.find((x) => x.id === ref);
    return t && { id, kind: 'trap', label: T('Exam trap {0}', t.id), front: t.title, back: t.body, link: `/app/modules/${t.module}`, where: t.where ?? T('Chapter {0}', t.chapter) };
  }
  if (kind === 'term') {
    const t = glossary().find((x) => x.id === ref);
    return t && { id, kind: 'term', label: T('Glossary'), front: t.en, back: t.fr, definition: t.def?.[lang] ?? null, link: t.module ? `/app/modules/${t.module}` : null, where: T('Chapter {0}', t.chapter) };
  }
  if (kind === 'q') {
    const [q] = loadQuestions(db, [ref]);
    return q && { id, kind: 'question', label: T('Missed question'), front: '', back: '', link: '/app/notebook', where: '', question: { ...toPublic(q), ...solution(q), explanation: q.explanation } };
  }
  return null;
}

/** Cards to review today: the due ones (oldest first), then up to NEW_PER_DAY new ones. */
export function flashcardSession(db: Db, userId: number, decks: Deck[], lang: Lang = 'en') {
  const all = deckCards(db, userId, decks);
  const inDeck = new Set(all);
  const today = day();
  const rows = db.all('SELECT card_id, box, due_on FROM flashcards WHERE user_id = ?', userId).filter((r) => inDeck.has(r.card_id));
  const seen = new Set(rows.map((r) => r.card_id as string));
  const introducedToday = Number(db.get("SELECT count(*) n FROM flashcards WHERE user_id = ? AND date(first_seen_at) = date('now')", userId)!.n);
  const due = rows.filter((r) => r.due_on <= today).sort((a, b) => (a.due_on < b.due_on ? -1 : a.due_on > b.due_on ? 1 : a.box - b.box)).map((r) => r.card_id as string);
  // Missed questions are always due: they are what the learner most needs to see again.
  const fresh = all.filter((c) => !seen.has(c));
  const missed = fresh.filter((c) => c.startsWith('q:'));
  const others = fresh.filter((c) => !c.startsWith('q:')).slice(0, Math.max(0, NEW_PER_DAY - introducedToday));
  const ids = [...due, ...missed, ...others].slice(0, 60);
  const boxes = [1, 2, 3, 4, 5].map((b) => rows.filter((r) => r.box === b).length);
  return {
    decks, today, intervals: INTERVALS.slice(1), new_per_day: NEW_PER_DAY,
    counts: { total: all.length, seen: rows.length, due: due.length, new: missed.length + others.length, boxes },
    cards: ids.map((id) => ({ ...cardContent(db, id, lang), box: rows.find((r) => r.card_id === id)?.box ?? 0 })).filter((c) => c.id),
  };
}

export function reviewCard(db: Db, userId: number, cardId: string, knew: boolean) {
  const row = db.get('SELECT box FROM flashcards WHERE user_id = ? AND card_id = ?', userId, cardId);
  const box = knew ? Math.min(5, (row?.box ?? 1) + 1) : 1;
  const due = day(INTERVALS[box]);
  db.run(`INSERT INTO flashcards (user_id, card_id, box, due_on, reviews, lapses, last_reviewed_at) VALUES (?,?,?,?,1,?,datetime('now'))
          ON CONFLICT (user_id, card_id) DO UPDATE SET box = excluded.box, due_on = excluded.due_on, reviews = reviews + 1,
          lapses = lapses + excluded.lapses, last_reviewed_at = excluded.last_reviewed_at`, userId, cardId, box, due, knew ? 0 : 1);
  return { card_id: cardId, box, due_on: due, days: INTERVALS[box] };
}
