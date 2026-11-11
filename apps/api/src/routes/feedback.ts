/**
 * Feedback on the whole training (rating 1–5 + comment), opened near the end of the learning plan,
 * and the learner's badges. Admins and trainers read the feedback in the portal.
 */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { requireStaff, requireUser } from '../auth.js';
import { activeSession, moduleStates } from '../services/analytics.js';
import { badgesFor, CATEGORY_TITLES, evaluateAchievements } from '../services/achievements.js';

/** Feedback opens once 80% of the plan is done (and stays open once the plan is finished). */
export const FEEDBACK_THRESHOLD = 80;
export const MAX_COMMENT = 3000;

export function feedbackState(db: Db, uid: number) {
  const session = activeSession(db, uid);
  if (!session) return null;
  const states = moduleStates(db, uid, session.module_ids);
  const items = states.reduce((a, s) => a + s.lessons.total + s.labs.total + (s.quiz ? 1 : 0), 0);
  const done = states.reduce((a, s) => a + s.lessons.completed + s.labs.completed + (s.quiz?.passed ? 1 : 0), 0);
  const pct = items ? Math.round((done / items) * 100) : 0;
  const fb = db.get('SELECT rating, comment, created_at, updated_at FROM training_feedback WHERE user_id = ? AND session_id = ?', uid, session.id);
  return { eligible: pct >= FEEDBACK_THRESHOLD, threshold: FEEDBACK_THRESHOLD, pct, plan: session.plan_name, feedback: fb ?? null };
}

export function feedbackRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/me/feedback', { preHandler: requireUser }, async (req, reply) => {
    const s = feedbackState(db, req.user!.id);
    if (!s) return reply.code(409).send({ error: 'No active learning session', code: 'NO_SESSION' });
    return { ...s, max_comment: MAX_COMMENT };
  });

  app.put('/api/me/feedback', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const s = feedbackState(db, uid);
    if (!s) return reply.code(409).send({ error: 'No active learning session', code: 'NO_SESSION' });
    if (!s.eligible) return reply.code(403).send({ error: `Feedback opens when ${FEEDBACK_THRESHOLD}% of your learning plan is done` });
    const body = (req.body ?? {}) as { rating?: number; comment?: string };
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return reply.code(400).send({ error: 'Choose a rating from 1 to 5 stars' });
    const comment = String(body.comment ?? '').trim();
    if (comment.length > MAX_COMMENT) return reply.code(400).send({ error: `The comment is too long (${MAX_COMMENT} characters max)` });
    const session = activeSession(db, uid)!;
    db.run(`INSERT INTO training_feedback (user_id, session_id, plan_id, rating, comment) VALUES (?,?,?,?,?)
            ON CONFLICT (user_id, session_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, updated_at = datetime('now')`,
      uid, session.id, session.plan_id, rating, comment);
    return { ...feedbackState(db, uid), achievements: evaluateAchievements(db, uid) };
  });

  app.get('/api/me/badges', { preHandler: requireUser }, async (req) => {
    const fresh = evaluateAchievements(db, req.user!.id);
    return { new_badges: fresh, badges: badgesFor(db, req.user!.id), categories: CATEGORY_TITLES };
  });

  // ── Portal ──────────────────────────────────────────────────
  app.get('/api/admin/feedback', { preHandler: requireStaff }, async () => {
    const rows = db.all(
      `SELECT f.rating, f.comment, f.created_at, f.updated_at, f.plan_id, tp.name plan, u.id user_id, u.name, u.email, c.name cohort
       FROM training_feedback f JOIN users u ON u.id = f.user_id LEFT JOIN training_plans tp ON tp.id = f.plan_id
       LEFT JOIN cohorts c ON c.id = u.cohort_id ORDER BY f.updated_at DESC`);
    const count = rows.length;
    const distribution = [1, 2, 3, 4, 5].map((r) => rows.filter((x) => x.rating === r).length);
    return {
      summary: { count, average: count ? Math.round((rows.reduce((a, x) => a + x.rating, 0) / count) * 10) / 10 : null, distribution },
      feedback: rows,
    };
  });
}
