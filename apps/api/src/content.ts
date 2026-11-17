/**
 * Loads the curriculum from content/*.yaml and imports it into the database.
 * The YAML files are the initial source of truth; after import, admins edit the
 * content in the database (with versioning) through the admin interface.
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { Db, json } from './db.js';

export interface QuestionDef {
  id: string; type: string; prompt: string; code?: string; options: string[]; answer: number[];
  explanation?: string; skills?: string[]; objectives?: string[];
  /** matching: { right: [...] } · fill: { blanks: [[accepted…], …] } */
  extra?: { right?: string[]; blanks?: string[][] };
  /** Shuffle the options at import (off by default: book explanations refer to option letters). */
  shuffle?: boolean;
}

export const QUESTION_TYPES = ['single', 'multiple', 'true_false', 'scenario', 'code', 'domc', 'hotspot', 'ordering', 'matching', 'fill'];

/** Problems with one question definition (empty list = valid). */
export function questionProblems(q: QuestionDef): string[] {
  const n = q.options?.length ?? 0;
  const a = q.answer ?? [];
  const inRange = (x: number, max: number) => Number.isInteger(x) && x >= 0 && x < max;
  if (!QUESTION_TYPES.includes(q.type)) return [`unknown type ${q.type}`];
  if (q.type === 'fill') return q.extra?.blanks?.length && q.extra.blanks.every((b) => b.length) ? [] : ['fill question without accepted answers'];
  if (n < 2) return ['needs at least 2 options'];
  if (q.type === 'domc') return a.length === n && a.every((x) => x === 0 || x === 1) ? [] : ['domc answer must give 1/0 for every option'];
  if (q.type === 'ordering') return [...a].sort((x, y) => x - y).join() === [...Array(n).keys()].join() ? [] : ['ordering answer must be a permutation of the options'];
  if (q.type === 'matching') {
    const r = q.extra?.right?.length ?? 0;
    return r >= 2 && a.length === n && a.every((x) => inRange(x, r)) ? [] : ['matching answer must give a right-hand item for every option'];
  }
  if (!a.length) return ['no answer'];
  return a.every((x) => inRange(x, n)) ? [] : [`answer out of range`];
}
export interface ModuleDef {
  id: string; phase: number; order: number; title: string; summary: string; level: string; minutes: number;
  /** A course outside the dbt book (for example `sql-bootcamp`): added to a plan by its `tracks` (plans.yaml), not by `modules: all`. */
  track?: string;
  skills: string[]; objectives: string[]; pdf_chapters?: string[]; capstone?: boolean;
  intro: { objectives: string[]; prerequisites: string[] };
  lessons: { id: string; title: string; kind: string; minutes: number; body: string; checkpoints?: string[] }[];
  quiz: null | { id: string; title: string; pass_score: number; questions: QuestionDef[] };
  labs: any[];
}

const read = (dir: string, f: string) => YAML.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

export function loadContent(dir: string) {
  const modules: ModuleDef[] = fs.readdirSync(path.join(dir, 'modules'))
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => read(path.join(dir, 'modules'), f))
    .sort((a, b) => a.order - b.order);
  return {
    skills: read(dir, 'skills.yaml') as { id: string; name: string; category: string; description?: string }[],
    certification: read(dir, 'certification.yaml'),
    plans: read(dir, 'plans.yaml') as any[],
    mock: read(dir, 'mock-exams.yaml') as { exams: any[]; bank: QuestionDef[] },
    modules,
  };
}

export type Content = ReturnType<typeof loadContent>;

/** Basic referential validation so that broken content never reaches the database. */
export function validateContent(c: Content): string[] {
  const errors: string[] = [];
  const skills = new Set(c.skills.map((s) => s.id));
  const objectives = new Set<string>(c.certification.domains.flatMap((d: any) => d.objectives.map((o: any) => o.id)));
  const moduleIds = new Set(c.modules.map((m) => m.id));
  const seen = new Set<string>();
  const uniq = (id: string, what: string) => { if (seen.has(id)) errors.push(`duplicate ${what} id ${id}`); seen.add(id); };
  const checkQ = (q: QuestionDef, where: string) => {
    uniq(q.id, 'question');
    q.options ??= [];
    q.answer ??= [];
    for (const p of questionProblems(q)) errors.push(`${where}/${q.id}: ${p}`);
    for (const s of q.skills ?? []) if (!skills.has(s)) errors.push(`${where}/${q.id}: unknown skill ${s}`);
    for (const o of q.objectives ?? []) if (!objectives.has(o)) errors.push(`${where}/${q.id}: unknown objective ${o}`);
  };
  for (const m of c.modules) {
    uniq(m.id, 'module');
    for (const s of m.skills) if (!skills.has(s)) errors.push(`${m.id}: unknown skill ${s}`);
    for (const o of m.objectives) if (!objectives.has(o)) errors.push(`${m.id}: unknown objective ${o}`);
    for (const p of m.intro?.prerequisites ?? []) if (!moduleIds.has(p)) errors.push(`${m.id}: unknown prerequisite ${p}`);
    for (const l of m.lessons) uniq(l.id, 'lesson');
    if (m.quiz) { uniq(m.quiz.id, 'quiz'); m.quiz.questions.forEach((q) => checkQ(q, m.id)); }
    for (const lab of m.labs ?? []) {
      uniq(lab.id, 'lab');
      for (const s of lab.skills ?? []) if (!skills.has(s)) errors.push(`${lab.id}: unknown skill ${s}`);
      for (const st of lab.steps) if (!st.checks?.length) errors.push(`${lab.id}/${st.id}: no checks`);
    }
  }
  c.mock.bank.forEach((q) => checkQ(q, 'bank'));
  const bankIds = new Set(c.mock.bank.map((q) => q.id));
  for (const e of c.mock.exams) for (const id of e.questions ?? []) if (!bankIds.has(id)) errors.push(`mock ${e.id}: unknown question ${id}`);
  for (const p of c.plans) {
    if (Array.isArray(p.modules)) for (const id of p.modules) if (!moduleIds.has(id)) errors.push(`plan ${p.id}: unknown module ${id}`);
  }
  return errors;
}

/**
 * Deterministically shuffles answer options (seeded by the question id) so the correct
 * answer is not always at the position the author wrote it. True/False keeps its order.
 */
export function shuffleOptions(q: QuestionDef): QuestionDef {
  if (!['single', 'multiple', 'scenario', 'code'].includes(q.type) || q.options.length < 3) return q;
  let seed = [...q.id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { ...q, options: order.map((i) => q.options[i]), answer: q.answer.map((a) => order.indexOf(a)).sort((a, b) => a - b) };
}

function insertQuestions(db: Db, quizId: string, defs: QuestionDef[]) {
  const qs = defs.map((q) => (q.shuffle ? shuffleOptions(q) : q));
  qs.forEach((q, i) => {
    db.run(`INSERT INTO questions (id, quiz_id, ord, type, prompt, code, options, answer, explanation, extra) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      q.id, quizId, i, q.type, q.prompt, q.code ?? null, json.str(q.options ?? []), json.str(q.answer ?? []), q.explanation ?? '', json.str(q.extra ?? {}));
    for (const s of new Set(q.skills ?? [])) db.run('INSERT INTO question_skills VALUES (?,?)', q.id, s);
    for (const o of new Set(q.objectives ?? [])) db.run('INSERT INTO question_objectives VALUES (?,?)', q.id, o);
  });
}

/** Replaces all catalog tables with the YAML content. User data is untouched. */
export function importContent(db: Db, c: Content) {
  const errors = validateContent(c);
  if (errors.length) throw new Error('Invalid content:\n - ' + errors.join('\n - '));
  // Foreign keys are disabled during the import so that user history (attempts, lab sessions…)
  // that references content is never cascade-deleted when the catalog is refreshed.
  db.raw.exec('PRAGMA foreign_keys = OFF');
  try { db.tx(() => {
    for (const t of ['plan_modules', 'training_plans', 'question_objectives', 'question_skills', 'questions', 'quizzes',
      'lab_skills', 'labs', 'lessons', 'module_objectives', 'module_skills', 'modules', 'cert_objectives', 'cert_domains',
      'skills', 'mock_exams']) {
      db.run(`DELETE FROM ${t}`);
    }
    for (const s of c.skills) db.run('INSERT INTO skills VALUES (?,?,?,?)', s.id, s.name, s.category, s.description ?? null);
    c.certification.domains.forEach((d: any, i: number) => {
      db.run('INSERT INTO cert_domains VALUES (?,?,?,?,?,?)', d.id, d.code, d.name, d.weight, c.certification.guide_version, i);
      d.objectives.forEach((o: any, j: number) => db.run('INSERT INTO cert_objectives VALUES (?,?,?,?)', o.id, d.id, o.text, j));
    });
    for (const m of c.modules) {
      db.run(`INSERT INTO modules (id, phase, ord, title, summary, level, minutes, is_capstone, data) VALUES (?,?,?,?,?,?,?,?,?)`,
        m.id, m.phase, m.order, m.title, m.summary, m.level, m.minutes, m.capstone ? 1 : 0,
        json.str({ intro: m.intro, pdf_chapters: m.pdf_chapters ?? [], track: m.track ?? null }));
      for (const s of new Set(m.skills)) db.run('INSERT INTO module_skills VALUES (?,?)', m.id, s);
      for (const o of new Set(m.objectives)) db.run('INSERT INTO module_objectives VALUES (?,?)', m.id, o);
      m.lessons.forEach((l, i) => db.run(`INSERT INTO lessons (id, module_id, ord, kind, title, minutes, body_md, checkpoints) VALUES (?,?,?,?,?,?,?,?)`,
        l.id, m.id, i + 1, l.kind, l.title, l.minutes, l.body, json.str(l.checkpoints ?? [])));
      if (m.quiz) {
        db.run('INSERT INTO quizzes (id, module_id, title, pass_score, kind) VALUES (?,?,?,?,?)', m.quiz.id, m.id, m.quiz.title, m.quiz.pass_score, 'module');
        insertQuestions(db, m.quiz.id, m.quiz.questions);
      }
      (m.labs ?? []).forEach((lab, i) => {
        const { id, title, difficulty, minutes, skills, capstone, ...data } = lab;
        db.run(`INSERT INTO labs (id, module_id, ord, title, difficulty, minutes, is_capstone, data) VALUES (?,?,?,?,?,?,?,?)`,
          id, m.id, i + 1, title, difficulty, minutes, capstone ? 1 : 0, json.str(data));
        for (const s of new Set<string>(skills ?? [])) db.run('INSERT INTO lab_skills VALUES (?,?)', id, s);
      });
    }
    db.run('INSERT INTO quizzes (id, module_id, title, pass_score, kind) VALUES (?,?,?,?,?)', 'cert-bank', null, 'Certification bank', 65, 'bank');
    insertQuestions(db, 'cert-bank', c.mock.bank);
    for (const e of c.mock.exams) {
      db.run('INSERT INTO mock_exams (id, title, description, num_questions, time_limit_minutes, pass_score, seed, question_ids) VALUES (?,?,?,?,?,?,?,?)',
        e.id, e.title, e.description, e.questions?.length || e.num_questions, e.time_limit_minutes, e.pass_score, e.seed, e.questions?.length ? json.str(e.questions) : null);
    }
    const allModules = c.modules.filter((m) => !m.track).map((m) => m.id);
    const trackOf = (v: unknown) => (typeof v === 'string' && v.startsWith('track:') ? c.modules.filter((m) => m.track === v.slice(6)).map((m) => m.id) : null);
    c.plans.forEach((p, i) => {
      db.run('INSERT INTO training_plans VALUES (?,?,?,?,?,?,?,?,?)', p.id, p.name, p.tagline, p.description, p.pace, p.weekly_hours,
        p.certification ? 1 : 0, p.modules === 'custom' ? 1 : 0, i);
      let ids: string[] = p.modules === 'all' ? allModules : trackOf(p.modules) ?? (Array.isArray(p.modules) ? p.modules : []);
      // `tracks`: whole courses outside the book (the SQL Bootcamp) in the plan, right after Start here (SQL before dbt).
      const extra = ((p.tracks ?? []) as string[]).flatMap((t) => trackOf(`track:${t}`) ?? []).filter((id) => !ids.includes(id));
      if (extra.length) { const at = ids[0] === 'c00-start-here' ? 1 : 0; ids = [...ids.slice(0, at), ...extra, ...ids.slice(at)]; }
      ids.forEach((mid, j) => db.run('INSERT INTO plan_modules VALUES (?,?,?)', p.id, mid, j));
    });
    // Active sessions follow their plan when it gains modules (the SQL Bootcamp added to every plan): the new modules are
    // inserted at their place in the plan, nothing is removed, progress is kept. Custom plans keep the learner's choice.
    for (const s of db.all("SELECT ls.id, ls.plan_id, ls.module_ids FROM learning_sessions ls JOIN training_plans tp ON tp.id = ls.plan_id WHERE ls.status = 'active' AND tp.is_custom = 0")) {
      const have = json.parse<string[]>(s.module_ids, []);
      const plan = db.all('SELECT module_id FROM plan_modules WHERE plan_id = ? ORDER BY ord', s.plan_id).map((r) => r.module_id as string);
      if (plan.every((id) => have.includes(id))) continue;
      const next = [...plan, ...have.filter((id) => !plan.includes(id))];
      db.run('UPDATE learning_sessions SET module_ids = ? WHERE id = ?', json.str(next), s.id);
    }
    // A plan that no longer exists (the separate "SQL Bootcamp" plan): the session is archived, the learner picks a plan
    // again on their next visit; their history (lessons, labs, attempts, badges) is kept.
    db.run("UPDATE learning_sessions SET status = 'archived' WHERE status = 'active' AND plan_id NOT IN (SELECT id FROM training_plans)");
    // Learning sessions built on modules that no longer exist (previous edition of the catalogue) are archived:
    // the learner chooses a plan again; their history (attempts, labs, badges) is kept.
    for (const s of db.all("SELECT id, module_ids FROM learning_sessions WHERE status = 'active'")) {
      const ids = json.parse<string[]>(s.module_ids, []);
      if (ids.length && !ids.some((id) => db.get('SELECT 1 x FROM modules WHERE id = ?', id))) {
        db.run("UPDATE learning_sessions SET status = 'archived' WHERE id = ?", s.id);
      }
    }
  }); } finally { db.raw.exec('PRAGMA foreign_keys = ON'); }
}
