/**
 * SQL practice (Chapter 4). The learner's SQL runs in the browser (DuckDB-WASM, on the book's practice database);
 * the browser sends the result as text (every value cast to VARCHAR by DuckDB) and the API compares it with the
 * expected result computed by the same engine (content/practice/sql.yaml, see scripts/book/sql/expected.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { config } from '../config.js';
import { makeP, makeT, type Lang, type T } from '../i18n.js';

export interface SqlExercise {
  id: string; group: string; title: string; prompt: string; hint?: string; hints?: string[]; difficulty?: string; explain?: string; starter?: string;
  solution: string; check?: string; ordered?: boolean; names?: boolean;
  require?: { pattern: string; message: string }; forbid?: { pattern: string; message: string };
  expected: { columns: string[]; rows: (string | null)[][] };
}
export interface SqlGroup { id: string; lesson: string; title: string; concept: string; syntax?: string; label?: string }

/** Chapter 4 of the dbt book (sql.yaml) and the SQL Bootcamp (sql-bootcamp.yaml, and the labs of sql-bootcamp-labs.yaml), as one list. */
const FILES = ['sql.yaml', 'sql-bootcamp.yaml', 'sql-bootcamp-labs.yaml'];
let cache: { key: string; data: { groups: SqlGroup[]; exercises: SqlExercise[] } } | null = null;
export function sqlPractice() {
  const files = FILES.map((f) => path.join(config.contentDir, 'practice', f)).filter((f) => fs.existsSync(f));
  const key = files.map((f) => `${f}:${fs.statSync(f).mtimeMs}`).join('|');
  if (!cache || cache.key !== key) {
    const parts = files.map((f) => YAML.parse(fs.readFileSync(f, 'utf8')) ?? {});
    cache = { key, data: { groups: parts.flatMap((p) => p.groups ?? []), exercises: parts.flatMap((p) => p.exercises ?? []) } };
  }
  return cache.data;
}

/** The same text whatever small formatting differences: 5004.400000000001 → 5004.4, a midnight timestamp → its date. */
export function normValue(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(s)) { const n = Number(s); return Number.isFinite(n) ? String(Math.round(n * 1e4) / 1e4) : s; }
  const midnight = s.match(/^(\d{4}-\d{2}-\d{2})[ T]00:00:00(\.0+)?$/);
  return midnight ? midnight[1] : s;
}

const rowKey = (r: (string | null)[]) => JSON.stringify(r);

/** What the learner sees when the result is wrong: their result next to the expected one, with the differences marked. */
export interface DiffRow { n?: number; cells?: (string | null)[]; mark?: 'extra' | 'missing' | 'moved'; tag?: string; bad?: number[]; gap?: boolean }
export type SqlDiff =
  | { kind: 'columns'; hint: string; yours: { name: string; mark?: 'extra' }[]; expected: { name: string; mark?: 'missing' }[] }
  | { kind: 'rows' | 'values' | 'order'; hint: string; columns: { yours: string[]; expected: string[] }; yours: DiffRow[]; expected: DiffRow[]; total: { yours: number; expected: number }; matching: number };
export interface Verdict { ok: boolean; message: string; diff?: SqlDiff }

const MAX_SHOWN = 8;
/** The rows to show: the marked ones and their neighbours (the first rows when nothing is marked). */
function pick(marked: number[], total: number): number[] {
  const set = new Set<number>(marked.slice(0, MAX_SHOWN - 2));
  if (!set.size) for (let i = 0; i < Math.min(4, total); i++) set.add(i);
  else for (const i of [...set]) for (const j of [i - 1, i + 1]) if (j >= 0 && j < total && set.size < MAX_SHOWN) set.add(j);
  return [...set].sort((a, b) => a - b);
}
/** Adds a "…" row wherever rows are skipped. */
function withGaps(idx: number[], total: number, row: (i: number) => DiffRow): DiffRow[] {
  const out: DiffRow[] = [];
  idx.forEach((i, k) => { if (k === 0 ? i > 0 : i > idx[k - 1] + 1) out.push({ gap: true }); out.push({ n: i + 1, ...row(i) }); });
  if (idx.length && idx[idx.length - 1] < total - 1) out.push({ gap: true });
  return out;
}

type Rows = (string | null)[][];
interface Say { T: T; P: (n: number, one: string, other: string) => string }
const rows_ = (S: Say, n: number) => S.P(n, '{0} row', '{0} rows');
function rowsDiff(S: Say, ex: SqlExercise, code: string, cols: { yours: string[]; expected: string[] }, g: Rows, w: Rows): { message: string; diff: SqlDiff } | null {
  const { T } = S;
  const base = { columns: cols, total: { yours: g.length, expected: w.length } };
  // Rows of the learner that are not expected, and expected rows the learner does not have (duplicates count).
  const left = new Map<string, number>();
  for (const r of w) left.set(rowKey(r), (left.get(rowKey(r)) ?? 0) + 1);
  const extra: number[] = [];
  g.forEach((r, i) => { const k = rowKey(r); const c = left.get(k) ?? 0; if (c > 0) left.set(k, c - 1); else extra.push(i); });
  const missing: number[] = [];
  w.forEach((r, i) => { const k = rowKey(r); const c = left.get(k) ?? 0; if (c > 0) { missing.push(i); left.set(k, c - 1); } });
  const matching = g.length - extra.length;

  if (!extra.length && !missing.length) {
    if (!ex.ordered) return null;
    const off = g.map((r, i) => i).filter((i) => rowKey(g[i]) !== rowKey(w[i]));
    if (!off.length) return null;
    const where = new Map<string, number[]>();
    for (const i of off) { const k = rowKey(w[i]); where.set(k, [...(where.get(k) ?? []), i]); }
    const first = Math.max(0, off[0] - 1);
    const idx = g.map((_, i) => i).slice(first, first + MAX_SHOWN);
    const isOff = new Set(off);
    return {
      message: T('The rows are right, but not in the expected order.'),
      diff: { ...base, kind: 'order', matching: g.length - off.length,
        hint: T('The first difference is at row {0}: check your ORDER BY (the column, asc or desc, and how ties are ordered).', off[0] + 1),
        yours: withGaps(idx, g.length, (i) => (isOff.has(i) ? { cells: g[i], mark: 'moved', tag: T('expected at row {0}', where.get(rowKey(g[i]))!.shift()! + 1) } : { cells: g[i] })),
        expected: withGaps(idx, w.length, (i) => ({ cells: w[i] })) },
    };
  }

  // Same rows with a few different values? Pair each unexpected row with the closest missing row.
  const ncols = cols.expected.length;
  if (extra.length === missing.length && extra.length <= 400 && ncols >= 2) {
    const free = new Set(missing);
    const pair = new Map<number, { j: number; bad: number[] }>();
    for (const i of extra) {
      let best: { j: number; bad: number[] } | null = null;
      for (const j of free) {
        const bad = g[i].map((v, c) => c).filter((c) => g[i][c] !== w[j][c]);
        if (!best || bad.length < best.bad.length) best = { j, bad };
      }
      if (!best || best.bad.length > Math.ceil(ncols / 2)) break;
      pair.set(i, best); free.delete(best.j);
    }
    if (pair.size === extra.length) {
      const badCols = [...new Set([...pair.values()].flatMap((p) => p.bad))];
      const name = (c: number) => (ex.names ? cols.expected[c] : cols.yours[c]);
      const idx = pick(extra, g.length);
      return {
        message: badCols.length === 1 ? T('The column {0} is different in {1}.', name(badCols[0]), rows_(S, extra.length))
          : T(extra.length === 1 ? '{0} has different values.' : '{0} have different values.', rows_(S, extra.length)),
        diff: { ...base, kind: 'values', matching,
          hint: badCols.length === 1
            ? T('The rows are the right ones, only {0} differs: check how you compute it (the aggregate, a filter, the unit, the rounding).', name(badCols[0]))
            : T('The rows are the right ones, but some values differ ({0}): check how you compute these columns.', badCols.map(name).join(', ')),
          yours: withGaps(idx, g.length, (i) => ({ cells: g[i], bad: pair.get(i)?.bad })),
          expected: withGaps(idx, g.length, (i) => (pair.has(i) ? { cells: w[pair.get(i)!.j], bad: pair.get(i)!.bad } : { cells: g[i] }))  },
      };
    }
  }

  const said = [
    extra.length && T('{0} should not be there', rows_(S, extra.length)),
    missing.length && T(missing.length === 1 ? '{0} is missing' : '{0} are missing', rows_(S, missing.length)),
  ].filter(Boolean).join(T(' and '));
  return {
    message: g.length !== w.length ? T(w.length === 1 ? 'Your query returns {0}; {1} is expected.' : 'Your query returns {0}; {1} are expected.', rows_(S, g.length), w.length) : `${said[0].toUpperCase()}${said.slice(1)}.`,
    diff: { ...base, kind: 'rows', matching,
      hint: !missing.length ? T('Your query keeps rows it should not: check your WHERE filter, the join (duplicated rows?) or a missing DISTINCT or GROUP BY.')
        : !extra.length ? T('Rows are lost on the way: check a WHERE that is too strict, an inner join that drops rows, or a LIMIT.')
        : /\blimit\b/i.test(code) ? T('Other rows than the expected ones: check your WHERE filter and the ORDER BY that decides which rows the LIMIT keeps.')
        : T('Rows appear and disappear: check your WHERE filter and the type of join.'),
      yours: withGaps(pick(extra, g.length), g.length, (i) => (extra.includes(i) ? { cells: g[i], mark: 'extra', tag: T('not expected') } : { cells: g[i] })),
      expected: withGaps(pick(missing, w.length), w.length, (i) => (missing.includes(i) ? { cells: w[i], mark: 'missing', tag: T('missing') } : { cells: w[i] })) },
  };
}

export function compareResult(ex: SqlExercise, code: string, got: { columns: string[]; rows: unknown[][] }, lang: Lang = 'en'): Verdict {
  const T = makeT(lang); const S: Say = { T, P: makeP(lang, T) };
  const want = ex.expected;
  const yours = got.columns.map(String);
  const cols_ = (n: number) => S.P(n, '{0} column', '{0} columns');
  const columnsDiff = (positional: boolean): SqlDiff => {
    const [y, e] = [new Set(yours.map((c) => c.toLowerCase())), new Set(want.columns.map((c) => c.toLowerCase()))];
    const same = (i: number) => yours[i]?.toLowerCase() === want.columns[i]?.toLowerCase();
    return {
      kind: 'columns',
      hint: yours.length !== want.columns.length
        ? T('Look at your SELECT list: it must return exactly {0}.', cols_(want.columns.length))
        : T('Look at your SELECT list: the columns must have these names (use AS) and come in this order.'),
      yours: yours.map((name, i) => ((positional ? same(i) : e.has(name.toLowerCase())) ? { name } : { name, mark: 'extra' })),
      expected: want.columns.map((name, i) => ((positional ? same(i) : y.has(name.toLowerCase())) ? { name } : { name, mark: 'missing' })),
    };
  };
  if (yours.length !== want.columns.length) {
    return { ok: false, diff: columnsDiff(false), message: T(want.columns.length === 1 ? 'Your result has {0}; {1} is expected{2}.' : 'Your result has {0}; {1} are expected{2}.', cols_(yours.length), want.columns.length, ex.names ? ` (${want.columns.join(', ')})` : '') };
  }
  if (ex.names && want.columns.some((c, i) => c.toLowerCase() !== yours[i].toLowerCase())) {
    return { ok: false, diff: columnsDiff(true), message: T('Check the column names and their order: expected {0}.', want.columns.join(', ')) };
  }
  const g = got.rows.map((r) => want.columns.map((_, c) => normValue(r[c])));
  const w = want.rows.map((r) => r.map(normValue));
  const d = rowsDiff(S, ex, code, { yours, expected: want.columns }, g, w);
  if (d) return { ok: false, ...d };
  if (ex.require && !new RegExp(ex.require.pattern, 'im').test(code)) return { ok: false, message: T('The result is right, but the exercise asks you to {0}.', ex.require.message) };
  if (ex.forbid && new RegExp(ex.forbid.pattern, 'im').test(code)) return { ok: false, message: T('The result is right, but {0}.', ex.forbid.message) };
  return { ok: true, message: T('Correct: your result matches the expected one.') };
}
