/**
 * Puts the SQL Bootcamp quizzes and labs written in scripts/bootcamp/extra/<module>.yaml (French + English) into the
 * course:
 *  - French (source): the quiz of each module file (content/modules/sbNN-*.yaml, replacing `quiz: null`), and the lab
 *    exercises in content/practice/sql-bootcamp-labs.yaml with their expected result computed by DuckDB-WASM;
 *  - English: the translation stores content/i18n/en/<module doc>.yaml and content/i18n/en/_sqlbl.yaml.
 *
 *   npx tsx scripts/bootcamp/extra/merge.ts            (all files)       --only sb04,sb05  (some modules)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { practiceDb, runCheck } from '../../book/sql/expected.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const here = path.join(root, 'scripts/bootcamp/extra');
const H = (s: string) => crypto.createHash('sha1').update(s, 'utf8').digest('hex').slice(0, 10);
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const files = fs.readdirSync(here).filter((f) => /^sbp?\d+\.yaml$/.test(f) && (!only || only.includes(f.replace('.yaml', '')))).sort();

// Every text in double quotes: no value is read as a date, a number or a boolean by another YAML reader.
const Q = { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' } as const;
const storePath = (doc: string) => path.join(root, 'content/i18n/en', `${doc}.yaml`);
const loadStore = (doc: string) => (fs.existsSync(storePath(doc)) ? YAML.parse(fs.readFileSync(storePath(doc), 'utf8'))?.units ?? {} : {});
function saveStore(doc: string, units: Record<string, { h: string; t: string }>) {
  const sorted = Object.fromEntries(Object.entries(units).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.writeFileSync(storePath(doc), `# Translation of ${doc} (fr → en), made with scripts/i18n/content.py — edit with \`apply\`, not by hand.\n`
    + YAML.stringify({ doc, from: 'fr', to: 'en', units: sorted }, Q));
}

const labsFile = path.join(root, 'content/practice/sql-bootcamp-labs.yaml');
const labs = fs.existsSync(labsFile) ? YAML.parse(fs.readFileSync(labsFile, 'utf8')) : { groups: [], exercises: [] };
const labStore = loadStore('_sqlbl');

for (const f of files) {
  const src = YAML.parse(fs.readFileSync(path.join(here, f), 'utf8'));
  const mod: string = src.module;
  const modFile = fs.readdirSync(path.join(root, 'content/modules')).find((x) => x.startsWith(`${mod}-`))!;
  const doc = mod;   // SQL Bootcamp translations are stored under the short module id (content/i18n/en/sb05.yaml)
  const store = loadStore(doc);

  // Quiz (French in the module file, English in its translation store).
  const qs = src.quiz?.questions ?? [];
  if (qs.length) {
    const questions = qs.map((q: any) => {
      const out: any = { id: q.id, type: q.type, prompt: q.prompt.fr };
      if (q.options) out.options = q.options.fr;
      out.answer = q.type === 'fill' ? [] : q.answer;
      if (q.type === 'fill') out.extra = { blanks: q.blanks };
      if (q.type === 'matching') out.extra = { right: q.right.fr };
      out.explanation = q.explanation.fr;
      out.skills = ['sql']; out.objectives = [];
      return out;
    });
    const quiz = { id: `${mod}-quiz`, title: 'Vérifie tes acquis', pass_score: 70, questions };
    const p = path.join(root, 'content/modules', modFile);
    let text = fs.readFileSync(p, 'utf8');
    const block = YAML.stringify({ quiz }, Q).trimEnd();
    if (/^quiz: null$/m.test(text)) text = text.replace(/^quiz: null$/m, () => block);
    else {
      // An earlier quiz: everything from `quiz:` to the next top-level key (multi-line texts contain blank lines).
      const start = text.search(/^quiz:$/m); const rest = text.slice(start + 1); const next = rest.search(/^[A-Za-z_]+:/m);
      text = text.slice(0, start) + block + '\n' + (next >= 0 ? rest.slice(next) : '');
    }
    fs.writeFileSync(p, text);
    for (const k of Object.keys(store)) if (k.startsWith('quiz/')) delete store[k];
    store['quiz/title'] = { h: H('Vérifie tes acquis'), t: 'Check yourself' };
    qs.forEach((q: any, i: number) => {
      const b = `quiz/questions/${q.id}`; const fq = questions[i];
      store[`${b}/prompt`] = { h: H(fq.prompt), t: q.prompt.en };
      (q.options?.fr ?? []).forEach((o: string, k: number) => { if (q.type !== 'hotspot') store[`${b}/options/${k}`] = { h: H(o), t: q.options.en[k] }; });
      (q.right?.fr ?? []).forEach((o: string, k: number) => { store[`${b}/extra/right/${k}`] = { h: H(o), t: q.right.en[k] }; });
      store[`${b}/explanation`] = { h: H(fq.explanation), t: q.explanation.en };
    });
    saveStore(doc, store);
  }

  // Labs (French + expected result in sql-bootcamp-labs.yaml, English in _sqlbl).
  const groups = src.labs?.groups ?? []; const exercises = src.labs?.exercises ?? [];
  labs.groups = labs.groups.filter((g: any) => !g.id.startsWith(`${mod}-`));
  labs.exercises = labs.exercises.filter((e: any) => !e.id.startsWith(`${mod}-`));
  for (const k of Object.keys(labStore)) if (new RegExp(`^(groups|exercises)/${mod}-`).test(k)) delete labStore[k];
  for (const g of groups) {
    labs.groups.push({ id: g.id, lesson: g.lesson, ...(g.label ? { label: g.label } : {}), title: g.title.fr, concept: g.concept.fr, ...(g.syntax ? { syntax: g.syntax } : {}) });
    labStore[`groups/${g.id}/title`] = { h: H(g.title.fr), t: g.title.en };
    labStore[`groups/${g.id}/concept`] = { h: H(g.concept.fr), t: g.concept.en };
  }
  let kept = 0;
  for (const e of exercises) {
    let expected;
    try { expected = runCheck(await practiceDb(), e.solution, e.check); } catch (x: any) { console.log(`  ✗ ${e.id}: ${String(x.message).split('\n')[0]} (left out)`); continue; }
    const asText = { columns: expected.columns, rows: expected.rows.map((r) => r.map((v) => (v === null ? null : String(v)))) };
    labs.exercises.push({ id: e.id, group: e.group, title: e.title.fr, prompt: e.prompt.fr, ordered: !!e.ordered, names: !!e.names, hint: e.hint.fr,
      solution: e.solution, ...(e.check ? { check: e.check } : {}), expected: asText });
    labStore[`exercises/${e.id}/title`] = { h: H(e.title.fr), t: e.title.en };
    labStore[`exercises/${e.id}/prompt`] = { h: H(e.prompt.fr), t: e.prompt.en };
    labStore[`exercises/${e.id}/hint`] = { h: H(e.hint.fr), t: e.hint.en };
    kept++;
  }
  console.log(`${mod}: ${qs.length} questions, ${groups.length} groups, ${kept}/${exercises.length} exercises`);
}

const order = (id: string) => id.replace(/\d+/g, (n) => n.padStart(4, '0'));
labs.groups.sort((a: any, b: any) => (order(a.id) < order(b.id) ? -1 : 1));
labs.exercises.sort((a: any, b: any) => (order(a.id) < order(b.id) ? -1 : 1));
fs.writeFileSync(labsFile, '# Written by scripts/bootcamp/extra/merge.ts from scripts/bootcamp/extra/<module>.yaml — edit those files, then re-run it.\n'
  + YAML.stringify(labs, Q));
saveStore('_sqlbl', labStore);
