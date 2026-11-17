import { Db, json } from '../db.js';

export interface PublicQuestion {
  id: string; type: string; prompt: string; code: string | null; options: string[]; multiple: boolean;
  skills: string[]; objectives: string[]; extra: Record<string, unknown>;
}

/** A learner's answer: option indexes / positional values, or text for fill-in-the-blank questions. */
export type Given = (number | string)[];

export function loadQuestions(db: Db, ids: string[]) {
  if (!ids.length) return [];
  const ph = ids.map(() => '?').join(',');
  const rows = db.all(`SELECT * FROM questions WHERE id IN (${ph})`, ...ids);
  const skills = db.all(`SELECT * FROM question_skills WHERE question_id IN (${ph})`, ...ids);
  const objs = db.all(`SELECT * FROM question_objectives WHERE question_id IN (${ph})`, ...ids);
  const byId = new Map(rows.map((q) => [q.id, {
    ...q, options: json.parse<string[]>(q.options, []), answer: json.parse<number[]>(q.answer, []),
    extra: json.parse<Record<string, any>>(q.extra ?? '{}', {}),
    skills: skills.filter((s) => s.question_id === q.id).map((s) => s.skill_id),
    objectives: objs.filter((o) => o.question_id === q.id).map((o) => o.objective_id),
  }]));
  return ids.map((id) => byId.get(id)).filter(Boolean) as any[];
}

/** What the learner may see before answering: never the answer (fill: only the number of blanks). */
export function toPublic(q: any): PublicQuestion {
  const extra: Record<string, unknown> = {};
  if (q.type === 'matching') extra.right = q.extra?.right ?? [];
  if (q.type === 'fill') extra.blanks = (q.extra?.blanks ?? [[]]).length;
  if (q.type === 'multiple') extra.choose = q.answer.length;   // the real exam says "choose 2"
  return {
    id: q.id, type: q.type, prompt: q.prompt, code: q.code, options: q.options,
    multiple: q.type === 'multiple' || (['single', 'true_false', 'scenario', 'code'].includes(q.type) && q.answer.length > 1),
    skills: q.skills, objectives: q.objectives, extra,
  };
}

/** The correct answer, for review screens. */
export const solution = (q: any) => ({ answer: q.answer, blanks: q.type === 'fill' ? q.extra?.blanks ?? [] : undefined });

export const sameAnswer = (given: number[], answer: number[]) =>
  given.length === answer.length && [...given].sort().every((v, i) => v === [...answer].sort()[i]);

const POSITIONAL = new Set(['domc', 'ordering', 'matching']);
/** Normalises a typed answer: case, surrounding quotes/backticks, spaces and trailing punctuation do not matter. */
export const normText = (s: string) => String(s).trim().toLowerCase().replace(/^[`'"]+|[`'".;]+$/g, '').replace(/\s+/g, ' ').trim();

/** Keeps only well-formed values for the question type (numbers, or short strings for fill). */
export function cleanGiven(q: any, raw: unknown): Given {
  const arr = Array.isArray(raw) ? raw : [];
  if (q.type === 'fill') return arr.slice(0, 10).map((v) => String(v ?? '').slice(0, 300));
  return arr.map(Number).filter((n) => Number.isInteger(n)).slice(0, 50);
}

export function isCorrect(q: any, given: Given): boolean {
  if (q.type === 'fill') {
    const blanks: string[][] = q.extra?.blanks ?? [];
    return blanks.length > 0 && given.length === blanks.length
      && blanks.every((acc, i) => acc.some((a) => normText(a) === normText(String(given[i] ?? ''))));
  }
  const nums = given.map(Number);
  if (POSITIONAL.has(q.type)) return nums.length === q.answer.length && nums.every((v, i) => v === q.answer[i]);
  return sameAnswer(nums, q.answer);
}

/**
 * Error Notebook bookkeeping for one graded answer: a wrong answer upserts an entry (and returns its id);
 * a later correct answer resolves it.
 */
export function noteAnswer(db: Db, userId: number, source: 'quiz' | 'mock', q: any, given: Given, correct: boolean): number | null {
  if (correct) {
    db.run("UPDATE error_notebook SET resolved_at = coalesce(resolved_at, datetime('now')) WHERE user_id = ? AND question_id = ?", userId, q.id);
    return null;
  }
  db.run(`INSERT INTO error_notebook (user_id, question_id, last_source, last_given) VALUES (?,?,?,?)
          ON CONFLICT (user_id, question_id) DO UPDATE SET occurrences = occurrences + 1, last_given = excluded.last_given,
          last_source = excluded.last_source, last_seen_at = datetime('now'), resolved_at = NULL`,
    userId, q.id, source, json.str(given));
  return db.get('SELECT id FROM error_notebook WHERE user_id = ? AND question_id = ?', userId, q.id)?.id ?? null;
}

/**
 * Grades answers, stores them (quiz results), and maintains the Error Notebook.
 * Questions already corrected one by one (`alreadyNoted`) were put in the notebook at that moment: not counted twice.
 */
export function gradeAndRecord(db: Db, userId: number, source: 'quiz' | 'mock', attemptId: number, questions: any[], responses: Record<string, unknown>, alreadyNoted: Set<string> = new Set()) {
  const results = questions.map((q) => {
    const given = cleanGiven(q, responses[q.id]);
    const correct = isCorrect(q, given);
    db.run('INSERT INTO answers (user_id, source, attempt_id, question_id, given, is_correct) VALUES (?,?,?,?,?,?)',
      userId, source, attemptId, q.id, json.str(given), correct ? 1 : 0);
    if (!alreadyNoted.has(q.id)) noteAnswer(db, userId, source, q, given, correct);
    return { question: q, given, correct };
  });
  const correct = results.filter((r) => r.correct).length;
  const pct = questions.length ? Math.round((correct / questions.length) * 100) : 0;
  return { results, correct, total: questions.length, pct };
}

/** Strong / weak areas by skill for a set of graded results. */
export function areas(db: Db, results: { question: any; correct: boolean }[]) {
  const names = new Map(db.all('SELECT id, name FROM skills').map((s) => [s.id, s.name]));
  const agg = new Map<string, { c: number; t: number }>();
  for (const r of results) for (const s of r.question.skills) {
    const a = agg.get(s) ?? { c: 0, t: 0 }; a.t++; if (r.correct) a.c++; agg.set(s, a);
  }
  const list = [...agg.entries()].map(([id, a]) => ({ id, name: names.get(id) ?? id, correct: a.c, total: a.t, pct: Math.round((a.c / a.t) * 100) }));
  return {
    strong: list.filter((s) => s.pct >= 75).sort((a, b) => b.pct - a.pct),
    improve: list.filter((s) => s.pct < 75).sort((a, b) => a.pct - b.pct),
  };
}

/** Deterministic PRNG (mulberry32) so mock exam composition is reproducible per attempt seed. */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Picks questions per domain proportionally to the exam weights. */
export function composeMockExam(db: Db, numQuestions: number, seed: number): string[] {
  const rand = rng(seed);
  const domains = db.all('SELECT * FROM cert_domains ORDER BY ord');
  const pool = db.all(
    `SELECT DISTINCT qo.question_id, o.domain_id FROM question_objectives qo JOIN cert_objectives o ON o.id = qo.objective_id`);
  const byDomain = new Map<string, string[]>();
  const used = new Set<string>();
  for (const r of pool) byDomain.set(r.domain_id, [...(byDomain.get(r.domain_id) ?? []), r.question_id]);
  const totalWeight = domains.reduce((a, d) => a + d.weight, 0) || 1;
  const picked: string[] = [];
  const shuffle = <T,>(arr: T[]) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (const d of domains) {
    const want = Math.max(1, Math.round((d.weight / totalWeight) * numQuestions));
    for (const q of shuffle(byDomain.get(d.id) ?? [])) {
      if (picked.filter((p) => (byDomain.get(d.id) ?? []).includes(p)).length >= want) break;
      if (!used.has(q)) { used.add(q); picked.push(q); }
    }
  }
  // Top up (or trim) to the exact size with any remaining questions.
  for (const q of shuffle(pool.map((r) => r.question_id))) {
    if (picked.length >= numQuestions) break;
    if (!used.has(q)) { used.add(q); picked.push(q); }
  }
  return shuffle(picked.slice(0, numQuestions));
}
