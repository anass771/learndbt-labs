/**
 * SQL practice (Chapter 4). The learner's SQL runs in the browser (DuckDB-WASM, on the book's practice database);
 * the browser sends the result as text (every value cast to VARCHAR by DuckDB) and the API compares it with the
 * expected result computed by the same engine (content/practice/sql.yaml, see scripts/book/sql/expected.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { config } from '../config.js';

export interface SqlExercise {
  id: string; group: string; title: string; prompt: string; hint?: string; hints?: string[]; difficulty?: string; explain?: string; starter?: string;
  solution: string; check?: string; ordered?: boolean; names?: boolean;
  require?: { pattern: string; message: string }; forbid?: { pattern: string; message: string };
  expected: { columns: string[]; rows: (string | null)[][] };
}
export interface SqlGroup { id: string; lesson: string; title: string; concept: string; syntax?: string }

let cache: { mtime: number; data: { groups: SqlGroup[]; exercises: SqlExercise[] } } | null = null;
export function sqlPractice() {
  const file = path.join(config.contentDir, 'practice', 'sql.yaml');
  let mtime = 0;
  try { mtime = fs.statSync(file).mtimeMs; } catch { return { groups: [], exercises: [] }; }
  if (!cache || cache.mtime !== mtime) cache = { mtime, data: YAML.parse(fs.readFileSync(file, 'utf8')) };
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
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function compareResult(ex: SqlExercise, code: string, got: { columns: string[]; rows: unknown[][] }): { ok: boolean; message: string } {
  const want = ex.expected;
  if (got.columns.length !== want.columns.length) {
    return { ok: false, message: `Your result has ${plural(got.columns.length, 'column')}; ${want.columns.length} ${want.columns.length === 1 ? 'is' : 'are'} expected${ex.names ? ` (${want.columns.join(', ')})` : ''}.` };
  }
  if (ex.names) {
    const bad = want.columns.filter((c, i) => c.toLowerCase() !== String(got.columns[i]).toLowerCase());
    if (bad.length) return { ok: false, message: `Check the column names and their order: expected ${want.columns.join(', ')}.` };
  }
  const g = got.rows.map((r) => r.map(normValue));
  const w = want.rows.map((r) => r.map(normValue));
  if (g.length !== w.length) return { ok: false, message: `Your query returns ${plural(g.length, 'row')}; ${w.length} ${w.length === 1 ? 'is' : 'are'} expected.` };
  if (ex.ordered) {
    const i = g.findIndex((r, k) => rowKey(r) !== rowKey(w[k]));
    if (i !== -1) {
      const sameSet = [...g].map(rowKey).sort().join() === [...w].map(rowKey).sort().join();
      return { ok: false, message: sameSet ? 'The rows are right, but not in the expected order.' : `Row ${i + 1} is not the expected one.` };
    }
  } else {
    const a = g.map(rowKey).sort(); const b = w.map(rowKey).sort();
    const wrong = a.filter((x, k) => x !== b[k]).length;
    if (wrong) return { ok: false, message: `The right number of rows, but ${plural(wrong, 'row')} ${wrong === 1 ? 'has' : 'have'} different values.` };
  }
  if (ex.require && !new RegExp(ex.require.pattern, 'im').test(code)) return { ok: false, message: `The result is right, but the exercise asks you to ${ex.require.message}.` };
  if (ex.forbid && new RegExp(ex.forbid.pattern, 'im').test(code)) return { ok: false, message: `The result is right, but ${ex.forbid.message}.` };
  return { ok: true, message: 'Correct: your result matches the expected one.' };
}
