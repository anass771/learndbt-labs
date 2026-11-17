/**
 * Second step of the SQL Bootcamp import (after convert.py):
 *  1. every SQL example of the lessons that runs on the practice database (DuckDB-WASM, the engine of the browser)
 *     becomes a live block (```sql run), rewritten from SQL Server to DuckDB when needed;
 *  2. the tasks of the course ("Tâche", "Énoncé", "Écris la requête…") become the exercises of a practice lab at the
 *     end of their lesson, with the expected result computed by the same engine (content/practice/sql-bootcamp.yaml).
 *
 *   npx tsx scripts/bootcamp/labs.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { practiceDb, runCheck } from '../book/sql/expected.js';
import { asText } from '../../apps/web/src/lib/sqlText.js';
import { changed, readOnly, toDuck } from './tsql.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'content/modules');
const conn = await practiceDb();

const runs = (sql: string) => { try { return conn.query(asText(sql)).schema.fields.length > 0; } catch { return false; } };
const plain = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*`]/g, '').replace(/\\([*|<>`])/g, '$1').replace(/\s+/g, ' ').trim();
const volatile = (sql: string) => /current_timestamp|current_date|\bnow\s*\(|random\s*\(/i.test(sql);
/** Is the final ORDER BY outside any parenthesis (so the order of the rows is part of the answer)? */
function ordered(sql: string) {
  let depth = 0; let found = false;
  const s = sql.replace(/--[^\n]*|'(?:[^']|'')*'/g, '');
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++; else if (s[i] === ')') depth--;
    else if (depth === 0 && /^order\s+by\b/i.test(s.slice(i, i + 12)) && !/\w/.test(s[i - 1] ?? ' ')) found = true;
  }
  return found;
}
const tables = (sql: string) => [...new Set([...sql.matchAll(/\b(?:from|join)\s+([A-Za-z_][\w.]*)/gi)].map((m) => m[1]))].filter((t) => !/^(select|\()$/i.test(t));

interface Block { orig: string; duck: string; ok: boolean; start: number; end: number }
const TASK = /^\*\*(Tâche(?: \d+)?|Énoncé)\s*[.:]?\*\*\s*[.:]?\s*([\s\S]*?)$/;
const groups: any[] = []; const exercises: any[] = [];
let live = 0; let rewritten = 0;

for (const file of fs.readdirSync(dir).filter((f) => f.startsWith('sb') && f.endsWith('.yaml')).sort()) {
  const full = path.join(dir, file);
  const header = fs.readFileSync(full, 'utf8').split('\n')[0];
  const mod = YAML.parse(fs.readFileSync(full, 'utf8'));
  for (const lesson of mod.lessons) {
    const body: string = lesson.body;
    // 1. Live blocks.
    const blocks: Block[] = [];
    for (const m of body.matchAll(/^```sql\n([\s\S]*?)\n```$/gm)) {
      const duck = toDuck(m[1]);
      blocks.push({ orig: m[1], duck, ok: readOnly(duck) && runs(duck), start: m.index!, end: m.index! + m[0].length });
    }
    // 2. Exercises: a task paragraph, then the query that answers it, inside one `## ` part of the lesson.
    const found: any[] = [];
    const parts = [...body.matchAll(/^## .*$/gm)].map((m) => m.index!);
    const bounds = [0, ...parts, body.length];
    for (let p = 0; p < bounds.length - 1; p++) {
      const [a, b] = [bounds[p], bounds[p + 1]];
      const text = body.slice(a, b);
      const heading = text.match(/^## (.*)$/m)?.[1] ?? lesson.title;
      const paras = [...text.matchAll(/(?:^|\n\n)([^\n][\s\S]*?)(?=\n\n|$)/g)].map((m) => ({ t: m[1], at: a + m.index! + (m[0].length - m[1].length) }));
      paras.forEach((para, k) => {
        const task = para.t.match(TASK);
        if (!task || task[2].trim().length < 15) return;
        const nextTask = paras.slice(k + 1).find((x) => TASK.test(x.t))?.at ?? b;
        const mine = blocks.filter((x) => x.ok && x.start > para.at && x.start < nextTask);
        if (!mine.length) return;
        const before = body.slice(para.at, mine[0].start);
        const pick = /tentative|naïve|naive|erreur|incorrect|problème/i.test(before) || /\berreur\b|ne fonctionne pas|incorrect/i.test(body.slice(mine[0].end, mine[0].end + 300)) ? mine[mine.length - 1] : mine[0];
        found.push({ title: plain(heading).replace(/^(Démonstration|Exemple|Cas d'usage|Tâche)\s*\d*\s*[:.–-]\s*/i, ''), prompt: task[2].trim(), block: pick });
      });
    }
    // "Vérifie tes acquis": the questions that ask for a query, with the answer given as inline code.
    for (const m of body.matchAll(/^\d+\. \*\*((?:(?!\*\*\s*Réponse)[\s\S])*?[ÉE]cris[\s\S]*?)\*\*\s*Réponse\s*:\s*([^\n]*)$/gm)) {
      const code = [...m[2].matchAll(/`([^`]{15,})`/g)].map((x) => x[1]).find((c) => /^\s*(select|with)\b/i.test(c));
      if (!code) continue;
      const duck = toDuck(code);
      if (readOnly(duck) && runs(duck)) found.push({ title: 'Vérifie tes acquis', prompt: m[1].replace(/\*\*/g, '').replace(/\s*Quel est le résultat \?/, '').trim(), block: { orig: code, duck, ok: true, start: -1, end: -1 } });
    }
    const seen = new Set<string>();
    const mineEx = found.filter((f) => { const k = f.block.duck.replace(/\s+/g, ' ').toLowerCase(); if (seen.has(k) || volatile(f.block.duck)) return false; seen.add(k); return true; });
    if (mineEx.length) {
      const first = body.split('\n\n').find((x) => x && !/^(#|>|\||!|```|-|\d+\.)/.test(x) && plain(x).length > 60) ?? lesson.title;
      const concept = plain(first);
      const syntax = blocks.find((x) => !x.ok && x.orig.split('\n').length <= 12 && /nom_de_la_table|colonne|condition|table\b|\.\.\./i.test(x.orig))?.orig;
      groups.push({ id: lesson.id, lesson: lesson.id, label: (lesson.title.match(/^(\d+\.\d+)/)?.[1]) ?? mod.title, title: lesson.title.replace(/^\d+\.\d+\s+/, ''),
        concept: concept.length > 420 ? `${concept.slice(0, 420).replace(/\s\S*$/, '')}…` : concept, ...(syntax ? { syntax } : {}) });
      mineEx.forEach((f, i) => {
        const sql = f.block.duck.replace(/^\s*--[^\n]*\n/, '').trim();
        const ex: any = { id: `${lesson.id}-e${i + 1}`, group: lesson.id, title: (f.title[0].toUpperCase() + f.title.slice(1)).slice(0, 90), prompt: f.prompt, ordered: ordered(sql), names: false,
          hint: `Tables : ${tables(sql).map((t) => `\`${t}\``).join(', ') || '—'}.`, solution: sql };
        if (changed(f.block.orig, f.block.duck)) ex.explain = `Le cours utilise SQL Server ; ici le moteur est DuckDB, d'où quelques différences d'écriture. Version du cours :\n\n\`\`\`sql\n${f.block.orig.trim()}\n\`\`\``;
        ex.expected = runCheck(conn, sql, null);
        exercises.push(ex);
      });
    }
    // Rewrite the lesson: live blocks, from the end so that positions stay right.
    let out = body;
    for (const x of [...blocks].reverse()) {
      if (!x.ok) continue;
      live++;
      const note = changed(x.orig, x.duck) ? `\n\n> [!NOTE|Dans SQL Server (version du cours)]\n>\n> \`\`\`sql\n${x.orig.trim().split('\n').map((l) => `> ${l}`.trimEnd()).join('\n')}\n> \`\`\`` : '';
      if (note) rewritten++;
      out = `${out.slice(0, x.start)}\`\`\`sql run\n${x.duck.trim()}\n\`\`\`${note}${out.slice(x.end)}`;
    }
    lesson.body = out;
  }
  fs.writeFileSync(full, `${header}\n${YAML.stringify(mod, { lineWidth: 0, blockQuote: 'literal' })}`);
}
const banner = '# Generated by scripts/bootcamp/labs.ts from the SQL Bootcamp lessons — re-run the script instead of editing.\n';
fs.writeFileSync(path.join(root, 'content/practice/sql-bootcamp.yaml'), banner + YAML.stringify({ groups, exercises }, { lineWidth: 0 }));
console.log(`${live} live SQL blocks (${rewritten} rewritten for DuckDB) · ${groups.length} practice labs · ${exercises.length} exercises`);
process.exit(0);
