import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireUser } from '../auth.js';
import {
  activeSession, certification, learningStats, logActivity, moduleStates, nextStep, PHASES, recommendations, skillsMastery, trajectory,
} from '../services/analytics.js';
import { badgesFor, evaluateAchievements } from '../services/achievements.js';
import { feedbackState } from './feedback.js';
import { celebrate } from '../services/celebrations.js';
import { cleanGiven, isCorrect, loadQuestions, solution, toPublic } from '../services/quiz.js';
import { todayView } from '../services/today.js';
import { search } from '../services/search.js';

export function learningRoutes(app: FastifyInstance, db: Db) {
  // ── Public catalog ─────────────────────────────────────────────
  app.get('/api/catalog', async () => {
    const plans = db.all('SELECT * FROM training_plans ORDER BY ord').map((p) => ({
      ...p, certification: !!p.certification, is_custom: !!p.is_custom,
      module_ids: db.all('SELECT module_id FROM plan_modules WHERE plan_id = ? ORDER BY ord', p.id).map((r) => r.module_id),
    }));
    const modules = db.all("SELECT id, phase, ord, title, summary, level, minutes, is_capstone FROM modules WHERE status = 'published' ORDER BY ord");
    const counts = {
      modules: modules.length,
      lessons: Number(db.get('SELECT count(*) n FROM lessons')!.n),
      labs: Number(db.get('SELECT count(*) n FROM labs')!.n),
      questions: Number(db.get('SELECT count(*) n FROM questions')!.n),
      mock_exams: Number(db.get('SELECT count(*) n FROM mock_exams')!.n),
    };
    const domains = db.all('SELECT * FROM cert_domains ORDER BY ord');
    const objectives = db.all('SELECT * FROM cert_objectives ORDER BY ord');
    return {
      plans, modules, counts, phases: PHASES,
      certification: domains.map((d) => ({ ...d, objectives: objectives.filter((o) => o.domain_id === d.id) })),
    };
  });

  // ── Onboarding: create the learning session ─────────────────────
  app.post('/api/me/session', { preHandler: requireUser }, async (req, reply) => {
    const body = (req.body ?? {}) as { plan_id?: string; module_ids?: string[]; level?: string; known_skills?: string[]; goal?: string; weekly_hours?: number; target_date?: string };
    const plan = body.plan_id ? db.get('SELECT * FROM training_plans WHERE id = ?', body.plan_id) : undefined;
    if (!plan) return reply.code(400).send({ error: 'Unknown training plan' });
    let moduleIds: string[];
    if (plan.is_custom) {
      const valid = new Set(db.all("SELECT id FROM modules WHERE status = 'published'").map((r) => r.id));
      const order = new Map(db.all('SELECT id, ord FROM modules').map((r) => [r.id, r.ord]));
      moduleIds = [...new Set(body.module_ids ?? [])].filter((id) => valid.has(id)).sort((a, b) => order.get(a)! - order.get(b)!);
      if (!moduleIds.length) return reply.code(400).send({ error: 'Pick at least one module for a custom plan' });
    } else {
      moduleIds = db.all('SELECT module_id FROM plan_modules WHERE plan_id = ? ORDER BY ord', plan.id).map((r) => r.module_id);
    }
    if (body.target_date && Number.isNaN(Date.parse(body.target_date))) return reply.code(400).send({ error: 'Invalid target date' });
    db.tx(() => {
      db.run("UPDATE learning_sessions SET status = 'archived' WHERE user_id = ? AND status = 'active'", req.user!.id);
      db.run('INSERT INTO learning_sessions (user_id, plan_id, module_ids, starting_point, weekly_hours, target_date) VALUES (?,?,?,?,?,?)',
        req.user!.id, plan.id, json.str(moduleIds),
        json.str({ level: body.level ?? 'beginner', known_skills: body.known_skills ?? [], goal: body.goal ?? '' }),
        body.weekly_hours ?? plan.weekly_hours, body.target_date ?? null);
    });
    logActivity(db, req.user!.id, 'session_started', plan.id, `Started the ${plan.name} plan`);
    return { session: activeSession(db, req.user!.id) };
  });

  app.get('/api/me/session', { preHandler: requireUser }, async (req) => ({ session: activeSession(db, req.user!.id) ?? null }));

  // ── Dashboard ─────────────────────────────────────────────────
  app.get('/api/me/dashboard', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const session = activeSession(db, uid);
    if (!session) return reply.code(409).send({ error: 'No active learning session', code: 'NO_SESSION' });
    const states = moduleStates(db, uid, session.module_ids);
    const skills = skillsMastery(db, uid, session.module_ids);
    const items = states.reduce((a, s) => a + s.lessons.total + s.labs.total + (s.quiz ? 1 : 0), 0);
    const done = states.reduce((a, s) => a + s.lessons.completed + s.labs.completed + (s.quiz?.passed ? 1 : 0), 0);
    const cert = certification(db, uid, session.module_ids);
    const current = states.find((s) => s.status === 'in_progress') ?? states.find((s) => s.status !== 'completed') ?? null;
    const currentLab = db.get(
      `SELECT s.lab_id, l.title, s.step_state FROM lab_sessions s JOIN labs l ON l.id = s.lab_id
       WHERE s.user_id = ? AND s.status = 'in_progress' ORDER BY s.id DESC LIMIT 1`, uid);
    return {
      session: { id: session.id, plan_id: session.plan_id, plan_name: session.plan_name, started_at: session.started_at, target_date: session.target_date, weekly_hours: session.weekly_hours, starting_point: session.starting_point },
      progress: {
        pct: items ? Math.round((done / items) * 100) : 0,
        modules_completed: states.filter((s) => s.status === 'completed').length,
        modules_total: states.length,
        labs_completed: states.reduce((a, s) => a + s.labs.completed, 0),
        labs_total: states.reduce((a, s) => a + s.labs.total, 0),
        lessons_completed: states.reduce((a, s) => a + s.lessons.completed, 0),
        lessons_total: states.reduce((a, s) => a + s.lessons.total, 0),
      },
      current_module: current ? { id: current.id, title: current.title, pct: current.pct } : null,
      current_lab: currentLab ? { id: currentLab.lab_id, title: currentLab.title } : null,
      next_milestone: current ? { id: current.id, title: current.title } : null,
      next_step: nextStep(db, uid, states),
      readiness: { score: cert.score, status: cert.status },
      stats: learningStats(db, uid),
      skills,
      recommendations: recommendations(db, uid, states, skills),
      trajectory: trajectory(states).map((p) => ({ phase: p.phase, code: p.code, title: p.title, pct: p.pct, status: p.status })),
      // Pace badges (streaks, marathon…) can be earned without finishing anything: checked on each visit.
      new_badges: evaluateAchievements(db, uid),
      achievements: badgesFor(db, uid),
      feedback: feedbackState(db, uid),
      today: todayView(db, uid, session, states),
    };
  });

  // ── My learning plan / trajectory ─────────────────────────────
  app.get('/api/me/plan', { preHandler: requireUser }, async (req, reply) => {
    const session = activeSession(db, req.user!.id);
    if (!session) return reply.code(409).send({ error: 'No active learning session', code: 'NO_SESSION' });
    const states = moduleStates(db, req.user!.id, session.module_ids);
    const items = states.reduce((a, s) => a + s.lessons.total + s.labs.total + (s.quiz ? 1 : 0), 0);
    const done = states.reduce((a, s) => a + s.lessons.completed + s.labs.completed + (s.quiz?.passed ? 1 : 0), 0);
    const remainingMin = states.filter((s) => s.status !== 'completed').reduce((a, s) => a + Math.round(s.minutes * (1 - s.pct / 100)), 0);
    return {
      session: { plan_id: session.plan_id, plan_name: session.plan_name, weekly_hours: session.weekly_hours, target_date: session.target_date, started_at: session.started_at, starting_point: session.starting_point },
      pct: items ? Math.round((done / items) * 100) : 0,
      remaining_minutes: remainingMin,
      phases: trajectory(states),
    };
  });

  // ── Module & lessons ──────────────────────────────────────────
  app.get('/api/modules/:id', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const m = db.get("SELECT * FROM modules WHERE id = ?", id);
    if (!m) return reply.code(404).send({ error: 'Module not found' });
    const uid = req.user!.id;
    const session = activeSession(db, uid);
    const state = moduleStates(db, uid, session?.module_ids.includes(id) ? session.module_ids : [id]).find((s) => s.id === id)!;
    const data = json.parse<any>(m.data, {});
    const lessons = db.all(
      `SELECT l.id, l.ord, l.kind, l.title, l.minutes, coalesce(p.status, 'not_started') status FROM lessons l
       LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ?
       WHERE l.module_id = ? ORDER BY l.ord`, uid, id);
    const labs = db.all(
      `SELECT l.id, l.title, l.difficulty, l.minutes, l.is_capstone, coalesce(s.status, 'not_started') status FROM labs l
       LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ? WHERE l.module_id = ? ORDER BY l.ord`, uid, id);
    const skills = db.all('SELECT s.* FROM module_skills ms JOIN skills s ON s.id = ms.skill_id WHERE ms.module_id = ?', id);
    const objectives = db.all(
      `SELECT o.id, o.text, d.name domain, d.code FROM module_objectives mo JOIN cert_objectives o ON o.id = mo.objective_id
       JOIN cert_domains d ON d.id = o.domain_id WHERE mo.module_id = ? ORDER BY d.ord, o.ord`, id);
    const prereqs = db.all(`SELECT id, title FROM modules WHERE id IN (${(data.intro?.prerequisites ?? []).map(() => '?').join(',') || "''"})`, ...(data.intro?.prerequisites ?? []));
    const quiz = db.get('SELECT id, title, pass_score FROM quizzes WHERE module_id = ?', id);
    const quizCount = quiz ? Number(db.get('SELECT count(*) n FROM questions WHERE quiz_id = ?', quiz.id)!.n) : 0;
    return {
      module: { id: m.id, phase: m.phase, ord: m.ord, title: m.title, summary: m.summary, level: m.level, minutes: m.minutes, is_capstone: !!m.is_capstone, pdf_chapters: data.pdf_chapters ?? [], objectives: data.intro?.objectives ?? [] },
      state, lessons, labs, skills, cert_objectives: objectives, prerequisites: prereqs,
      quiz: quiz ? { ...quiz, questions: quizCount, best: state?.quiz?.best ?? null, passed: state?.quiz?.passed ?? false } : null,
      in_plan: !!session?.module_ids.includes(id),
    };
  });

  app.get('/api/lessons/:id', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const l = db.get('SELECT * FROM lessons WHERE id = ?', id);
    if (!l) return reply.code(404).send({ error: 'Lesson not found' });
    const uid = req.user!.id;
    db.run(`INSERT INTO user_progress (user_id, item_type, item_id, status) VALUES (?, 'lesson', ?, 'in_progress')
            ON CONFLICT DO NOTHING`, uid, id);
    const siblings = db.all(
      `SELECT l.id, l.title, l.kind, l.minutes, coalesce(p.status, 'not_started') status FROM lessons l
       LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ?
       WHERE l.module_id = ? ORDER BY l.ord`, uid, l.module_id);
    const progress = db.get("SELECT status FROM user_progress WHERE user_id = ? AND item_type = 'lesson' AND item_id = ?", uid, id);
    const note = db.get("SELECT body, updated_at FROM notes WHERE user_id = ? AND ref_type = 'lesson' AND ref_id = ?", uid, id);
    const mod = db.get('SELECT id, title, phase FROM modules WHERE id = ?', l.module_id);
    const checkpoints = loadQuestions(db, json.parse<string[]>(l.checkpoints ?? '[]', [])).map(toPublic);
    return { lesson: { id: l.id, title: l.title, kind: l.kind, minutes: l.minutes, body_md: l.body_md, module_id: l.module_id, status: progress?.status ?? 'in_progress' }, module: mod, siblings, note: note ?? null, checkpoints };
  });

  app.get('/api/search', { preHandler: requireUser }, async (req) => {
    const q = String((req.query as any)?.q ?? '').slice(0, 120);
    return search(db, q);
  });

  /** Checkpoint inside a lesson: immediate feedback, nothing graded (the chapter quiz stays the assessment). */
  app.post('/api/lessons/:id/checkpoint', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const l = db.get('SELECT checkpoints FROM lessons WHERE id = ?', id);
    const { question_id, given } = (req.body ?? {}) as { question_id?: string; given?: unknown };
    if (!l || !question_id || !json.parse<string[]>(l.checkpoints, []).includes(question_id)) return reply.code(404).send({ error: 'Checkpoint not found' });
    const [q] = loadQuestions(db, [question_id]);
    return { correct: isCorrect(q, cleanGiven(q, given)), ...solution(q), explanation: q.explanation };
  });

  app.post('/api/lessons/:id/complete', { preHandler: requireUser }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const l = db.get('SELECT * FROM lessons WHERE id = ?', id);
    if (!l) return reply.code(404).send({ error: 'Lesson not found' });
    const uid = req.user!.id;
    db.run(`INSERT INTO user_progress (user_id, item_type, item_id, status, completed_at) VALUES (?, 'lesson', ?, 'completed', datetime('now'))
            ON CONFLICT (user_id, item_type, item_id) DO UPDATE SET status = 'completed', completed_at = coalesce(completed_at, datetime('now'))`, uid, id);
    logActivity(db, uid, 'lesson_completed', id, l.title);
    return { ok: true, achievements: evaluateAchievements(db, uid), celebrations: celebrate(db, uid, { type: 'lesson', id }) };
  });

  // ── Notes, heartbeat, achievements ───────────────────────────
  app.put('/api/me/notes/:type/:ref', { preHandler: requireUser }, async (req, reply) => {
    const { type, ref } = req.params as { type: string; ref: string };
    if (!['lesson', 'lab', 'module'].includes(type)) return reply.code(400).send({ error: 'Invalid note type' });
    const body = String((req.body as any)?.body ?? '').slice(0, 50_000);
    db.run(`INSERT INTO notes (user_id, ref_type, ref_id, body) VALUES (?,?,?,?)
            ON CONFLICT (user_id, ref_type, ref_id) DO UPDATE SET body = excluded.body, updated_at = datetime('now')`, req.user!.id, type, ref, body);
    return { ok: true };
  });

  app.get('/api/me/notes', { preHandler: requireUser }, async (req) => ({
    notes: db.all(
      `SELECT n.*, coalesce(l.title, lb.title, m.title) title FROM notes n
       LEFT JOIN lessons l ON n.ref_type = 'lesson' AND l.id = n.ref_id
       LEFT JOIN labs lb ON n.ref_type = 'lab' AND lb.id = n.ref_id
       LEFT JOIN modules m ON n.ref_type = 'module' AND m.id = n.ref_id
       WHERE n.user_id = ? AND n.body <> '' ORDER BY n.updated_at DESC`, req.user!.id),
  }));

  app.post('/api/me/heartbeat', { preHandler: requireUser }, async (req) => {
    const { ref, seconds } = (req.body ?? {}) as { ref?: string; seconds?: number };
    const s = Math.max(0, Math.min(120, Number(seconds) || 0));
    if (s > 0) logActivity(db, req.user!.id, 'heartbeat', ref ?? null, null, s);
    return { ok: true };
  });

  app.get('/api/me/profile', { preHandler: requireUser }, async (req) => {
    const uid = req.user!.id;
    const session = activeSession(db, uid);
    const sessions = db.all(
      `SELECT ls.id, ls.plan_id, tp.name plan_name, ls.status, ls.started_at FROM learning_sessions ls
       JOIN training_plans tp ON tp.id = ls.plan_id WHERE ls.user_id = ? ORDER BY ls.id DESC`, uid);
    const history = db.all(
      `SELECT date(submitted_at) day, round(avg(score_pct)) score FROM quiz_attempts WHERE user_id = ? GROUP BY 1 ORDER BY 1`, uid);
    return {
      stats: learningStats(db, uid),
      skills: session ? skillsMastery(db, uid, session.module_ids) : [],
      sessions, score_history: history,
      activity: db.all("SELECT kind, label, ref, created_at FROM activity WHERE user_id = ? AND kind <> 'heartbeat' ORDER BY id DESC LIMIT 20", uid),
      achievements: badgesFor(db, uid),
    };
  });
}
