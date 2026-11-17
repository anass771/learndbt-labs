import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireUser } from '../auth.js';
import { activeSession, certification, logActivity, moduleStates, recommendations, skillsMastery } from '../services/analytics.js';
import { areas, cleanGiven, composeMockExam, gradeAndRecord, isCorrect, loadQuestions, noteAnswer, solution, toPublic, type Given } from '../services/quiz.js';
import { evaluateAchievements } from '../services/achievements.js';
import { celebrate } from '../services/celebrations.js';

const GRACE_MS = 60_000;

function verdict(pct: number) {
  if (pct >= 90) return 'Outstanding';
  if (pct >= 80) return 'Excellent Progress';
  if (pct >= 65) return 'Good Progress';
  if (pct >= 50) return 'Keep Going';
  return 'Needs Review';
}

import { objectiveView } from '../services/today.js';

export function assessmentRoutes(app: FastifyInstance, db: Db) {
  const quizQuestionIds = (quizId: string) => db.all('SELECT id FROM questions WHERE quiz_id = ? ORDER BY ord', quizId).map((r) => r.id);

  function detailed(results: { question: any; given: Given; correct: boolean }[]) {
    return results.map((r) => ({
      ...toPublic(r.question), given: r.given, ...solution(r.question), correct: r.correct, explanation: r.question.explanation,
    }));
  }

  // ── Module quizzes ────────────────────────────────────────────
  app.get('/api/quizzes/:id', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const quiz = db.get("SELECT q.*, m.title module_title FROM quizzes q LEFT JOIN modules m ON m.id = q.module_id WHERE q.id = ? AND q.kind = 'module'", id);
    if (!quiz) return reply.code(404).send({ error: 'Quiz not found' });
    const attempts = db.all('SELECT id, score_pct, passed, submitted_at FROM quiz_attempts WHERE user_id = ? AND quiz_id = ? ORDER BY id DESC', req.user!.id, id);
    return { quiz: { id: quiz.id, title: quiz.title, pass_score: quiz.pass_score, module_id: quiz.module_id, module_title: quiz.module_title }, questions: loadQuestions(db, quizQuestionIds(id)).map(toPublic), attempts };
  });

  /** One question corrected right away (chapter quiz). A wrong answer goes to the Error Notebook at once. */
  app.post('/api/quizzes/:id/check', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!db.get("SELECT 1 FROM quizzes WHERE id = ? AND kind = 'module'", id)) return reply.code(404).send({ error: 'Quiz not found' });
    const { question_id, given } = (req.body ?? {}) as { question_id: string; given?: Given };
    if (!quizQuestionIds(id).includes(question_id)) return reply.code(400).send({ error: 'Question not in this quiz' });
    const [q] = loadQuestions(db, [question_id]);
    const g = cleanGiven(q, given ?? []);
    const correct = isCorrect(q, g);
    const notebook_id = noteAnswer(db, req.user!.id, 'quiz', q, g, correct);
    return { correct, ...solution(q), explanation: q.explanation, notebook_id };
  });

  app.post('/api/quizzes/:id/attempts', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const quiz = db.get("SELECT * FROM quizzes WHERE id = ? AND kind = 'module'", id);
    if (!quiz) return reply.code(404).send({ error: 'Quiz not found' });
    const { responses = {}, duration_s = 0, checked = [] } = (req.body ?? {}) as { responses?: Record<string, Given>; duration_s?: number; checked?: string[] };
    const uid = req.user!.id;
    const questions = loadQuestions(db, quizQuestionIds(id));
    const attemptId = db.tx(() => {
      const r = db.run('INSERT INTO quiz_attempts (user_id, quiz_id, module_id, total, correct, score_pct, passed, duration_s) VALUES (?,?,?,?,?,?,?,?)',
        uid, id, quiz.module_id, questions.length, 0, 0, 0, Math.max(0, Math.round(Number(duration_s) || 0)));
      const attempt = Number(r.lastInsertRowid);
      const g = gradeAndRecord(db, uid, 'quiz', attempt, questions, responses, new Set(Array.isArray(checked) ? checked.map(String) : []));
      db.run('UPDATE quiz_attempts SET correct = ?, score_pct = ?, passed = ? WHERE id = ?', g.correct, g.pct, g.pct >= quiz.pass_score ? 1 : 0, attempt);
      return attempt;
    });
    const a = db.get('SELECT * FROM quiz_attempts WHERE id = ?', attemptId)!;
    logActivity(db, uid, 'quiz', id, `${quiz.title}: ${a.score_pct}%`);
    return { attempt_id: attemptId, score_pct: a.score_pct, passed: !!a.passed, achievements: evaluateAchievements(db, uid), celebrations: celebrate(db, uid, { type: 'quiz', attemptId }) };
  });

  app.get('/api/quiz-attempts/:id', { preHandler: requireUser }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const a = db.get(`SELECT a.*, q.title, q.pass_score, q.module_id, m.title module_title FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id
                      LEFT JOIN modules m ON m.id = q.module_id WHERE a.id = ? AND a.user_id = ?`, id, req.user!.id);
    if (!a) return reply.code(404).send({ error: 'Attempt not found' });
    const ans = db.all("SELECT * FROM answers WHERE source = 'quiz' AND attempt_id = ? AND user_id = ? ORDER BY id", id, req.user!.id);
    const qs = loadQuestions(db, ans.map((r) => r.question_id));
    const results = ans.map((r, i) => ({ question: qs[i], given: json.parse<Given>(r.given, []), correct: !!r.is_correct }));
    const previous = db.get('SELECT score_pct FROM quiz_attempts WHERE user_id = ? AND quiz_id = ? AND id < ? ORDER BY id DESC LIMIT 1', req.user!.id, a.quiz_id, id);
    const next = a.passed
      ? db.get(`SELECT m.id, m.title FROM modules m WHERE m.ord > (SELECT ord FROM modules WHERE id = ?) AND m.status = 'published' ORDER BY m.ord LIMIT 1`, a.module_id)
      : null;
    return {
      attempt: { id: a.id, quiz_id: a.quiz_id, title: a.title, module_id: a.module_id, module_title: a.module_title, score_pct: a.score_pct, correct: a.correct, total: a.total, passed: !!a.passed, pass_score: a.pass_score, duration_s: a.duration_s, submitted_at: a.submitted_at, verdict: verdict(a.score_pct), previous_score: previous?.score_pct ?? null },
      questions: detailed(results), areas: areas(db, results),
      recommendation: a.passed
        ? (next ? { title: `Continue with ${next.title}`, link: `/app/modules/${next.id}` } : { title: 'Head to the Certification Center', link: '/app/certification' })
        : { title: 'Review the lessons, then retake the quiz', link: `/app/modules/${a.module_id}` },
    };
  });

  app.get('/api/me/quiz-history', { preHandler: requireUser }, async (req) => ({
    attempts: db.all(
      `SELECT a.id, a.quiz_id, q.title, a.score_pct, a.passed, a.correct, a.total, a.duration_s, a.submitted_at
       FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.user_id = ? ORDER BY a.id DESC`, req.user!.id),
  }));

  // ── Error notebook ────────────────────────────────────────────
  app.get('/api/me/errors', { preHandler: requireUser }, async (req) => {
    const rows = db.all('SELECT * FROM error_notebook WHERE user_id = ? ORDER BY resolved_at IS NOT NULL, last_seen_at DESC', req.user!.id);
    const qs = loadQuestions(db, rows.map((r) => r.question_id));
    const qById = new Map(qs.map((q) => [q.id, q]));
    const skillNames = new Map(db.all('SELECT id, name FROM skills').map((s) => [s.id, s.name]));
    const entries = rows.filter((r) => qById.has(r.question_id)).map((r) => {
      const q = qById.get(r.question_id)!;
      return {
        id: r.id, question: { ...toPublic(q), ...solution(q), explanation: q.explanation },
        given: json.parse<Given>(r.last_given, []), occurrences: r.occurrences, source: r.last_source,
        first_seen_at: r.first_seen_at, last_seen_at: r.last_seen_at, resolved_at: r.resolved_at, note: r.note,
        skills: q.skills.map((s: string) => ({ id: s, name: skillNames.get(s) ?? s })),
      };
    });
    const bySkill = new Map<string, { id: string; name: string; open: number; total: number }>();
    for (const e of entries) for (const s of e.skills) {
      const a = bySkill.get(s.id) ?? { ...s, open: 0, total: 0 };
      a.total += e.occurrences; if (!e.resolved_at) a.open++;
      bySkill.set(s.id, a);
    }
    return { entries, by_skill: [...bySkill.values()].sort((a, b) => b.open - a.open || b.total - a.total) };
  });

  app.patch('/api/me/errors/:id', { preHandler: requireUser }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const { resolved, note } = (req.body ?? {}) as { resolved?: boolean; note?: string };
    const row = db.get('SELECT * FROM error_notebook WHERE id = ? AND user_id = ?', id, req.user!.id);
    if (!row) return reply.code(404).send({ error: 'Entry not found' });
    if (resolved !== undefined) db.run(`UPDATE error_notebook SET resolved_at = ${resolved ? "datetime('now')" : 'NULL'} WHERE id = ?`, id);
    if (note !== undefined) db.run('UPDATE error_notebook SET note = ? WHERE id = ?', String(note).slice(0, 5000), id);
    return { ok: true };
  });

  /** Re-try a single notebook question: correct answer resolves the entry. */
  app.post('/api/me/errors/:id/retry', { preHandler: requireUser }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const row = db.get('SELECT * FROM error_notebook WHERE id = ? AND user_id = ?', id, req.user!.id);
    if (!row) return reply.code(404).send({ error: 'Entry not found' });
    const [q] = loadQuestions(db, [row.question_id]);
    const given = cleanGiven(q, (req.body as any)?.given);
    const correct = isCorrect(q, given);
    if (correct) db.run("UPDATE error_notebook SET resolved_at = datetime('now') WHERE id = ?", id);
    else db.run("UPDATE error_notebook SET occurrences = occurrences + 1, last_given = ?, last_seen_at = datetime('now') WHERE id = ?", json.str(given), id);
    return { correct, ...solution(q), explanation: q.explanation };
  });

  // ── Training on one exam objective ────────────────────────────
  app.get('/api/objectives/:id', { preHandler: requireUser }, async (req, reply) => {
    const o = objectiveView(db, req.user!.id, (req.params as any).id);
    return o ?? reply.code(404).send({ error: 'Objective not found' });
  });

  /** Ten questions on the objective: the ones last answered wrong first, then the new ones, then the others. */
  app.get('/api/objectives/:id/train', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const objective = objectiveView(db, uid, (req.params as any).id);
    if (!objective) return reply.code(404).send({ error: 'Objective not found' });
    const rows = db.all(
      `SELECT qo.question_id id, (SELECT is_correct FROM answers a WHERE a.user_id = ? AND a.question_id = qo.question_id ORDER BY a.id DESC LIMIT 1) last
       FROM question_objectives qo WHERE qo.objective_id = ?`, uid, objective.id);
    const rank = (r: any) => (r.last === 0 ? 0 : r.last === null ? 1 : 2);
    const ids = rows.map((r) => ({ r, k: Math.random() })).sort((a, b) => rank(a.r) - rank(b.r) || a.k - b.k).slice(0, 10).map((x) => x.r.id as string);
    const byId = new Map(loadQuestions(db, ids).map((q) => [q.id, q]));
    return { objective, questions: ids.filter((i) => byId.has(i)).map((i) => toPublic(byId.get(i))) };
  });

  /** One training answer: graded at once, counted in the mastery, and kept in the Error Notebook when wrong. */
  app.post('/api/train/answer', { preHandler: requireUser }, async (req, reply) => {
    const { question_id, given } = (req.body ?? {}) as { question_id?: string; given?: unknown };
    const [q] = loadQuestions(db, [String(question_id ?? '')]);
    if (!q) return reply.code(404).send({ error: 'Question not found' });
    const uid = req.user!.id;
    const g = db.tx(() => gradeAndRecord(db, uid, 'quiz', 0, [q], { [q.id]: given }));
    logActivity(db, uid, 'train', q.id, null);
    return { correct: g.correct === 1, ...solution(q), explanation: q.explanation };
  });

  // ── Certification center ──────────────────────────────────────
  app.get('/api/certification', { preHandler: requireUser }, async (req) => {
    const uid = req.user!.id;
    const session = activeSession(db, uid);
    const moduleIds = session?.module_ids ?? db.all("SELECT id FROM modules WHERE status='published' ORDER BY ord").map((r) => r.id);
    const cert = certification(db, uid, moduleIds);
    const states = moduleStates(db, uid, moduleIds);
    const skills = skillsMastery(db, uid, moduleIds);
    const weak = cert.domains.filter((d) => d.accuracy !== null && d.accuracy < 65).map((d) => ({ id: d.id, name: d.name, accuracy: d.accuracy }));
    return { ...cert, target_date: session?.target_date ?? null, weak_domains: weak, recommendations: recommendations(db, uid, states, skills, req.lang) };
  });

  app.put('/api/certification/target', { preHandler: requireUser }, async (req, reply) => {
    const { target_date } = (req.body ?? {}) as { target_date?: string | null };
    if (target_date && Number.isNaN(Date.parse(target_date))) return reply.code(400).send({ error: 'Invalid date' });
    db.run("UPDATE learning_sessions SET target_date = ? WHERE user_id = ? AND status = 'active'", target_date ?? null, req.user!.id);
    return { ok: true };
  });

  // ── Mock exams ────────────────────────────────────────────────
  app.get('/api/mock-exams', { preHandler: requireUser }, async (req) => {
    const exams = db.all('SELECT * FROM mock_exams ORDER BY num_questions DESC');
    const attempts = db.all(
      'SELECT id, mock_exam_id, mode, score_pct, passed, started_at, submitted_at, deadline_at FROM mock_attempts WHERE user_id = ? ORDER BY id DESC', req.user!.id);
    return { exams: exams.map(({ question_ids, ...e }) => ({ ...e, fixed: !!question_ids, attempts: attempts.filter((a) => a.mock_exam_id === e.id) })) };
  });

  app.post('/api/mock-exams/:id/attempts', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const exam = db.get('SELECT * FROM mock_exams WHERE id = ?', id);
    if (!exam) return reply.code(404).send({ error: 'Mock exam not found' });
    const mode = (req.body as any)?.mode === 'practice' ? 'practice' : 'exam';
    const uid = req.user!.id;
    const n = Number(db.get('SELECT count(*) n FROM mock_attempts WHERE user_id = ? AND mock_exam_id = ?', uid, id)!.n);
    // Book mock exams have a fixed question list (in book order); others are drawn from the bank by domain weight.
    const fixed = json.parse<string[] | null>(exam.question_ids, null);
    const ids = fixed?.length ? fixed : composeMockExam(db, exam.num_questions, exam.seed * 7919 + uid * 31 + n);
    // Practice mode is not time-pressured (WCAG 2.2.1): a generous 24 h window; exam mode mirrors the real exam.
    const deadline = new Date(Date.now() + (mode === 'practice' ? 24 * 60 : exam.time_limit_minutes) * 60_000).toISOString();
    const r = db.run('INSERT INTO mock_attempts (user_id, mock_exam_id, mode, question_ids, deadline_at) VALUES (?,?,?,?,?)', uid, id, mode, json.str(ids), deadline);
    return { attempt_id: Number(r.lastInsertRowid) };
  });

  function getAttempt(id: number, uid: number) {
    const a = db.get('SELECT m.*, e.title, e.pass_score, e.time_limit_minutes FROM mock_attempts m JOIN mock_exams e ON e.id = m.mock_exam_id WHERE m.id = ? AND m.user_id = ?', id, uid);
    if (!a) return undefined;
    return { ...a, question_ids: json.parse<string[]>(a.question_ids, []), responses: json.parse<Record<string, Given>>(a.responses, {}), flagged: json.parse<string[]>(a.flagged, []) };
  }

  app.get('/api/mock-attempts/:id', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const a = getAttempt(Number((req.params as any).id), uid);
    if (!a) return reply.code(404).send({ error: 'Attempt not found' });
    const qs = loadQuestions(db, a.question_ids);
    const base = { id: a.id, mock_exam_id: a.mock_exam_id, title: a.title, mode: a.mode, started_at: a.started_at, deadline_at: a.deadline_at, submitted_at: a.submitted_at, time_limit_minutes: a.time_limit_minutes, pass_score: a.pass_score };
    if (!a.submitted_at) return { attempt: base, questions: qs.map(toPublic), responses: a.responses, flagged: a.flagged };
    const ans = db.all("SELECT * FROM answers WHERE source = 'mock' AND attempt_id = ? AND user_id = ? ORDER BY id", a.id, uid);
    const correctById = new Map(ans.map((r) => [r.question_id, { given: json.parse<Given>(r.given, []), correct: !!r.is_correct }]));
    const results = qs.map((q) => ({ question: q, given: correctById.get(q.id)?.given ?? [], correct: correctById.get(q.id)?.correct ?? false }));
    const domains = db.all('SELECT id, code, name FROM cert_domains ORDER BY ord');
    const ds = json.parse<Record<string, any>>(a.domain_scores, {});
    const previous = db.all('SELECT id, score_pct, mode, submitted_at, domain_scores FROM mock_attempts WHERE user_id = ? AND submitted_at IS NOT NULL AND id <> ? ORDER BY submitted_at DESC LIMIT 5', uid, a.id)
      .map((p) => ({ ...p, domain_scores: json.parse(p.domain_scores, {}) }));
    return {
      attempt: { ...base, score_pct: a.score_pct, correct: a.correct, total: qs.length, passed: !!a.passed, verdict: verdict(a.score_pct) },
      domains: domains.map((d) => ({ ...d, ...(ds[d.id] ?? { correct: 0, total: 0, pct: null }) })),
      questions: detailed(results), areas: areas(db, results), previous,
    };
  });

  app.put('/api/mock-attempts/:id/responses', { preHandler: requireUser }, async (req, reply) => {
    const a = getAttempt(Number((req.params as any).id), req.user!.id);
    if (!a) return reply.code(404).send({ error: 'Attempt not found' });
    if (a.submitted_at) return reply.code(409).send({ error: 'Attempt already submitted' });
    if (Date.now() > Date.parse(a.deadline_at) + GRACE_MS) return reply.code(409).send({ error: 'Time is up' });
    const { responses, flagged } = (req.body ?? {}) as { responses?: Record<string, Given>; flagged?: string[] };
    const allowed = new Set(a.question_ids);
    const clean = Object.fromEntries(Object.entries(responses ?? a.responses).filter(([k]) => allowed.has(k)));
    db.run('UPDATE mock_attempts SET responses = ?, flagged = ? WHERE id = ?', json.str(clean), json.str((flagged ?? a.flagged).filter((f: string) => allowed.has(f))), a.id);
    return { ok: true };
  });

  /** Practice mode only: immediate feedback on one question. */
  app.post('/api/mock-attempts/:id/check', { preHandler: requireUser }, async (req, reply) => {
    const a = getAttempt(Number((req.params as any).id), req.user!.id);
    if (!a) return reply.code(404).send({ error: 'Attempt not found' });
    if (a.mode !== 'practice') return reply.code(403).send({ error: 'Feedback is only available in practice mode' });
    const { question_id, given } = (req.body ?? {}) as { question_id: string; given: Given };
    if (!a.question_ids.includes(question_id)) return reply.code(400).send({ error: 'Question not in this attempt' });
    const [q] = loadQuestions(db, [question_id]);
    const g = cleanGiven(q, given ?? []);
    const correct = isCorrect(q, g);
    const notebook_id = noteAnswer(db, req.user!.id, 'mock', q, g, correct);
    return { correct, ...solution(q), explanation: q.explanation, notebook_id };
  });

  app.post('/api/mock-attempts/:id/submit', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const a = getAttempt(Number((req.params as any).id), uid);
    if (!a) return reply.code(404).send({ error: 'Attempt not found' });
    if (a.submitted_at) return { ok: true, attempt_id: a.id };
    const late = Date.now() > Date.parse(a.deadline_at) + GRACE_MS;
    const responses = late ? a.responses : ((req.body as any)?.responses ?? a.responses);
    const qs = loadQuestions(db, a.question_ids);
    db.tx(() => {
      const checked = a.mode === 'practice' && Array.isArray((req.body as any)?.checked) ? new Set<string>((req.body as any).checked.map(String)) : new Set<string>();
      const g = gradeAndRecord(db, uid, 'mock', a.id, qs, responses, checked);
      const objDomain = new Map(db.all('SELECT id, domain_id FROM cert_objectives').map((o) => [o.id, o.domain_id]));
      const ds: Record<string, { correct: number; total: number; pct: number }> = {};
      for (const r of g.results) {
        const doms = new Set<string>(r.question.objectives.map((o: string) => objDomain.get(o)).filter(Boolean));
        for (const d of doms) { ds[d] ??= { correct: 0, total: 0, pct: 0 }; ds[d].total++; if (r.correct) ds[d].correct++; }
      }
      for (const d of Object.values(ds)) d.pct = Math.round((d.correct / d.total) * 100);
      db.run("UPDATE mock_attempts SET submitted_at = datetime('now'), responses = ?, score_pct = ?, correct = ?, passed = ?, domain_scores = ? WHERE id = ?",
        json.str(responses), g.pct, g.correct, g.pct >= a.pass_score ? 1 : 0, json.str(ds), a.id);
    });
    const done = db.get('SELECT score_pct FROM mock_attempts WHERE id = ?', a.id)!;
    logActivity(db, uid, 'mock', a.mock_exam_id, `${a.title} (${a.mode}): ${done.score_pct}%`);
    return { ok: true, attempt_id: a.id, late, achievements: evaluateAchievements(db, uid), celebrations: celebrate(db, uid, { type: 'mock', attemptId: a.id }) };
  });
}
