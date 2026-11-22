/**
 * Checks one file of SQL Bootcamp quiz questions and labs written for a module (scripts/bootcamp/extra/<module>.yaml):
 * structure, answers, both languages, and every lab solution run on the practice database of the browser
 * (DuckDB-WASM, a fresh database for each exercise). Prints the first rows of each result.
 *
 *   npx tsx scripts/bootcamp/extra/check.ts scripts/bootcamp/extra/sb04.yaml [--rows 5]
 */
import fs from 'node:fs';
import YAML from 'yaml';
import { practiceDb, runCheck } from '../../book/sql/expected.js';

const file = process.argv[2];
const ROWS = Number(process.argv[process.argv.indexOf('--rows') + 1]) || 5;
const doc = YAML.parse(fs.readFileSync(file, 'utf8'));
const mod: string = doc.module;
const errors: string[] = [];
const err = (m: string) => errors.push(m);
const both = (o: any, where: string, arr = false) => {
  if (!o || typeof o !== 'object') return err(`${where}: needs {fr, en}`);
  for (const l of ['fr', 'en']) {
    const v = o[l];
    if (arr ? !Array.isArray(v) || !v.length || v.some((x: any) => typeof x !== 'string' || !x.trim()) : typeof v !== 'string' || !v.trim()) err(`${where}.${l}: missing or empty`);
  }
  if (arr && Array.isArray(o.fr) && Array.isArray(o.en) && o.fr.length !== o.en.length) err(`${where}: fr and en have different lengths`);
};
if (!/^sb(p?\d+)$/.test(mod ?? '')) err('module: expected like sb04 or sbp1');

const qs = doc.quiz?.questions ?? [];
if (qs.length < 6) err(`quiz: ${qs.length} questions (expected 8 to 12)`);
const ids = new Set<string>();
for (const q of qs) {
  const w = `quiz ${q.id}`;
  if (!new RegExp(`^${mod}-q\\d{2}$`).test(q.id)) err(`${w}: id must be ${mod}-qNN`);
  if (ids.has(q.id)) err(`${w}: duplicate id`); ids.add(q.id);
  both(q.prompt, `${w}.prompt`); both(q.explanation, `${w}.explanation`);
  const n = q.options?.fr?.length ?? 0;
  const a = q.answer;
  switch (q.type) {
    case 'single': both(q.options, `${w}.options`, true); if (!(Array.isArray(a) && a.length === 1 && a[0] >= 0 && a[0] < n)) err(`${w}: single needs answer [i]`); break;
    case 'multiple': both(q.options, `${w}.options`, true); if (!(Array.isArray(a) && a.length >= 2 && a.every((i: number) => i >= 0 && i < n) && new Set(a).size === a.length)) err(`${w}: multiple needs 2+ distinct indexes`); break;
    case 'ordering': both(q.options, `${w}.options`, true); if (!(Array.isArray(a) && a.length === n && new Set(a).size === n && a.every((i: number) => i >= 0 && i < n))) err(`${w}: ordering needs a permutation of 0..${n - 1}`); break;
    case 'matching': both(q.options, `${w}.options`, true); both(q.right, `${w}.right`, true);
      if (!(Array.isArray(a) && a.length === n && a.every((i: number) => i >= 0 && i < (q.right?.fr?.length ?? 0)))) err(`${w}: matching needs one right index per option`); break;
    case 'fill': {
      const blanks = q.blanks; const count = (s: string) => (s.match(/\\_\\_\\_/g) ?? []).length;
      if (!Array.isArray(blanks) || !blanks.length || blanks.some((b: any) => !Array.isArray(b) || !b.length)) err(`${w}: fill needs blanks [[accepted answers], …]`);
      for (const l of ['fr', 'en']) if (typeof q.prompt?.[l] === 'string' && count(q.prompt[l]) < (blanks?.length ?? 1)) err(`${w}.prompt.${l}: needs one \\_\\_\\_ per blank`);
      break;
    }
    default: err(`${w}: type must be single, multiple, ordering, matching or fill`);
  }
}

const groups = doc.labs?.groups ?? [];
const exercises = doc.labs?.exercises ?? [];
const gids = new Set(groups.map((g: any) => g.id));
for (const g of groups) {
  if (!g.id?.startsWith(`${mod}-`) || !g.lesson?.startsWith(`${mod}-`)) err(`group ${g.id}: id and lesson must start with ${mod}-`);
  both(g.title, `group ${g.id}.title`); both(g.concept, `group ${g.id}.concept`);
}
let ok = 0;
for (const e of exercises) {
  const w = `exercise ${e.id}`;
  if (!new RegExp(`^${mod}-`).test(e.id) || !gids.has(e.group)) err(`${w}: id must start with ${mod}- and group must exist`);
  both(e.title, `${w}.title`); both(e.prompt, `${w}.prompt`); both(e.hint, `${w}.hint`);
  if (typeof e.solution !== 'string' || !e.solution.trim()) { err(`${w}: solution missing`); continue; }
  try {
    const conn = await practiceDb();
    const r = runCheck(conn, e.solution, e.check);
    if (!r.columns.length) err(`${w}: the solution returns no columns`);
    else if (!r.rows.length && !e.empty_ok) err(`${w}: the solution returns no rows (set empty_ok: true if that is intended)`);
    ok++;
    console.log(`\n✓ ${e.id} — ${r.rows.length} row(s): ${r.columns.join(' | ')}`);
    for (const row of r.rows.slice(0, ROWS)) console.log('   ', row.map((v) => (v === null ? 'NULL' : String(v))).join(' | '));
  } catch (x: any) {
    err(`${w}: the solution fails on DuckDB: ${String(x.message ?? x).split('\n')[0]}`);
  }
}
console.log(`\n${mod}: ${qs.length} questions, ${groups.length} lab group(s), ${exercises.length} exercises (${ok} run).`);
if (errors.length) { console.log(`\n${errors.length} problem(s):`); for (const m of errors) console.log(' -', m); process.exit(1); }
console.log('No problem.');
