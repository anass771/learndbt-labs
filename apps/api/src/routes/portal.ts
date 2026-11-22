/**
 * Administrator portal API: access requests, learners follow-up, cohorts, audit log,
 * emails and GDPR operations. Admins have full access; trainers can read learner data.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireAdmin, requireStaff } from '../auth.js';
import { activeSession, certification, learningStats, moduleStates, skillsMastery } from '../services/analytics.js';
import { audit } from '../services/audit.js';
import { createResetToken, resetLink, WELCOME_DAYS } from '../services/password-reset.js';
import { badgesFor } from '../services/achievements.js';
import { enqueueEmail, processOutbox, sendNow, smtpConfigured, toLocale } from '../services/mailer.js';
import { deleteUserData, exportUserData } from '../services/privacy.js';
import { startLearningSession } from '../services/sessions.js';
import { workspace } from '../services/workspaceClient.js';
import { config } from '../config.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const actorOf = (req: FastifyRequest) => ({ id: req.user!.id, email: req.user!.email });

export function portalRoutes(app: FastifyInstance, db: Db) {
  const cohortName = (id: number | null) => (id ? db.get('SELECT name FROM cohorts WHERE id = ?', id)?.name ?? null : null);

  /** Progress summary of one user (used by the list, the dashboard and the detail page). */
  function summary(u: any) {
    const session = activeSession(db, u.id);
    let pct = 0; let modulesDone = 0; let modulesTotal = 0; let labsDone = 0; let readiness: number | null = null;
    if (session) {
      const states = moduleStates(db, u.id, session.module_ids);
      const items = states.reduce((a, s) => a + s.lessons.total + s.labs.total + (s.quiz ? 1 : 0), 0);
      const done = states.reduce((a, s) => a + s.lessons.completed + s.labs.completed + (s.quiz?.passed ? 1 : 0), 0);
      pct = items ? Math.round((done / items) * 100) : 0;
      modulesDone = states.filter((s) => s.status === 'completed').length;
      modulesTotal = states.length;
      labsDone = states.reduce((a, s) => a + s.labs.completed, 0);
      readiness = certification(db, u.id, session.module_ids).score;
    }
    const lastActivity = db.get('SELECT max(created_at) t FROM activity WHERE user_id = ?', u.id)?.t ?? null;
    const avg = db.get('SELECT round(avg(score_pct)) a FROM quiz_attempts WHERE user_id = ?', u.id)?.a ?? null;
    return {
      id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, company: u.company, job_title: u.job_title,
      locale: u.locale, created_at: u.created_at, last_seen_at: u.last_seen_at, cohort_id: u.cohort_id, cohort: cohortName(u.cohort_id),
      plan_id: session?.plan_id ?? null, plan: session?.plan_name ?? null, pct, modules_completed: modulesDone, modules_total: modulesTotal,
      labs_completed: labsDone, avg_score: avg, readiness, last_activity_at: lastActivity,
    };
  }

  const daysSince = (iso: string | null) => (iso ? (Date.now() - Date.parse(iso.replace(' ', 'T') + 'Z')) / 86400_000 : Infinity);
  const atRisk = (s: ReturnType<typeof summary>) => s.status === 'active' && s.role === 'learner' && (daysSince(s.last_activity_at ?? s.created_at) > 7 || (s.avg_score !== null && s.avg_score < 50));

  // ── Dashboard ─────────────────────────────────────────────────
  app.get('/api/admin/overview', { preHandler: requireStaff }, async () => {
    const count = (sql: string, ...p: any[]) => Number(db.get(sql, ...p)?.n ?? 0);
    const learners = db.all("SELECT * FROM users WHERE role = 'learner' AND status = 'active'").map(summary);
    let vm: any = null;
    try {
      const w = await workspace.list();
      const running = w.workspaces.filter((x) => x.state === 'running');
      vm = { running: running.length, total: w.workspaces.length, memory_bytes: running.reduce((a, x) => a + (x.memory_bytes ?? 0), 0), start_p50: w.start?.p50 ?? null };
    } catch { vm = null; }
    return {
      pending: count("SELECT count(*) n FROM users WHERE status = 'pending'"),
      active_learners: learners.length,
      suspended: count("SELECT count(*) n FROM users WHERE status = 'suspended'"),
      signups_7d: count("SELECT count(*) n FROM users WHERE created_at >= datetime('now','-7 days')"),
      active_7d: count("SELECT count(DISTINCT user_id) n FROM activity WHERE created_at >= datetime('now','-7 days')"),
      avg_progress: learners.length ? Math.round(learners.reduce((a, l) => a + l.pct, 0) / learners.length) : null,
      avg_readiness: learners.filter((l) => l.readiness !== null).length ? Math.round(learners.reduce((a, l) => a + (l.readiness ?? 0), 0) / learners.filter((l) => l.readiness !== null).length) : null,
      at_risk: learners.filter(atRisk).sort((a, b) => a.pct - b.pct).slice(0, 8),
      top: [...learners].sort((a, b) => b.pct - a.pct).slice(0, 5),
      recent_requests: db.all("SELECT id, name, email, company, created_at FROM users WHERE status = 'pending' ORDER BY id DESC LIMIT 5"),
      emails: { smtp_configured: smtpConfigured(), pending: count("SELECT count(*) n FROM email_outbox WHERE status = 'pending'"), failed: count("SELECT count(*) n FROM email_outbox WHERE status = 'failed'") },
      feedback: { count: count('SELECT count(*) n FROM training_feedback'), average: db.get('SELECT round(avg(rating), 1) a FROM training_feedback')?.a ?? null },
      discussions: { reported: count('SELECT count(DISTINCT r.post_id) n FROM discussion_reports r JOIN discussion_posts p ON p.id = r.post_id WHERE r.resolved_at IS NULL AND p.deleted_at IS NULL') },
      vm,
    };
  });

  // ── Access requests ───────────────────────────────────────────
  app.get('/api/admin/requests', { preHandler: requireAdmin }, async (req) => {
    const status = (req.query as any)?.status ?? 'pending';
    const rows = db.all(
      `SELECT id, name, email, company, job_title, motivation, locale, status, status_reason, created_at, status_changed_at FROM users
       WHERE status = ? ORDER BY ${status === 'pending' ? 'id ASC' : 'status_changed_at DESC'} LIMIT 500`, ['pending', 'rejected'].includes(status) ? status : 'pending');
    return { requests: rows };
  });

  app.post('/api/admin/requests/approve', { preHandler: requireAdmin }, async (req, reply) => {
    const { user_ids, plan_id, cohort_id, message, sql } = (req.body ?? {}) as { user_ids?: number[]; plan_id?: string | null; cohort_id?: number | null; message?: string; sql?: boolean };
    const ids = [...new Set((user_ids ?? []).map(Number).filter(Number.isInteger))];
    if (!ids.length) return reply.code(400).send({ error: 'Select at least one request' });
    if (plan_id && !db.get('SELECT id FROM training_plans WHERE id = ? AND is_custom = 0', plan_id)) return reply.code(400).send({ error: 'Unknown plan (custom plans are chosen by the learner)' });
    if (cohort_id && !db.get('SELECT id FROM cohorts WHERE id = ?', cohort_id)) return reply.code(400).send({ error: 'Unknown cohort' });
    const done: number[] = [];
    for (const id of ids) {
      const u = db.get("SELECT * FROM users WHERE id = ? AND status IN ('pending','rejected')", id);
      if (!u) continue;
      db.tx(() => {
        db.run("UPDATE users SET status = 'active', status_reason = NULL, status_changed_at = datetime('now'), status_changed_by = ?, cohort_id = coalesce(?, cohort_id) WHERE id = ?", req.user!.id, cohort_id ?? null, id);
      });
      let planName: string | null = null;
      if (plan_id) planName = startLearningSession(db, id, plan_id, { sql: sql === true }).name;
      audit(db, actorOf(req), 'account.approved', { id, email: u.email }, { plan_id: plan_id ?? null, with_sql: sql === true, cohort_id: cohort_id ?? null, message: message ? true : false });
      enqueueEmail(db, u.email, 'approved', toLocale(u.locale), { name: u.name, email: u.email, plan: planName, cohort: cohortName(cohort_id ?? u.cohort_id), message: message?.trim() || null,
        link: resetLink(createResetToken(db, id, req.user!.id, WELCOME_DAYS * 24 * 60)), days: WELCOME_DAYS });
      done.push(id);
    }
    processOutbox(db).catch(() => {});
    return { approved: done.length };
  });

  app.post('/api/admin/requests/reject', { preHandler: requireAdmin }, async (req, reply) => {
    const { user_ids, reason, notify = true } = (req.body ?? {}) as { user_ids?: number[]; reason?: string; notify?: boolean };
    const ids = [...new Set((user_ids ?? []).map(Number).filter(Number.isInteger))];
    if (!ids.length) return reply.code(400).send({ error: 'Select at least one request' });
    let n = 0;
    for (const id of ids) {
      const u = db.get("SELECT * FROM users WHERE id = ? AND status = 'pending'", id);
      if (!u) continue;
      db.run("UPDATE users SET status = 'rejected', status_reason = ?, status_changed_at = datetime('now'), status_changed_by = ? WHERE id = ?", reason?.trim() || null, req.user!.id, id);
      db.run('DELETE FROM auth_sessions WHERE user_id = ?', id);
      audit(db, actorOf(req), 'account.rejected', { id, email: u.email }, { reason: reason?.trim() || null, notified: !!notify });
      if (notify) enqueueEmail(db, u.email, 'rejected', toLocale(u.locale), { name: u.name, reason: reason?.trim() || null });
      n++;
    }
    processOutbox(db).catch(() => {});
    return { rejected: n };
  });

  // ── Learners ──────────────────────────────────────────────────
  app.get('/api/admin/learners', { preHandler: requireStaff }, async (req) => {
    const q = req.query as { status?: string; cohort?: string; role?: string; search?: string };
    const where: string[] = ["status <> 'pending'"]; const params: any[] = [];
    if (q.status && q.status !== 'all') { where.push('status = ?'); params.push(q.status); }
    if (q.cohort === 'none') where.push('cohort_id IS NULL');
    else if (q.cohort) { where.push('cohort_id = ?'); params.push(Number(q.cohort)); }
    if (q.role) { where.push('role = ?'); params.push(q.role); }
    if (q.search) { where.push('(lower(name) LIKE ? OR lower(email) LIKE ? OR lower(coalesce(company, \'\')) LIKE ?)'); const s = `%${q.search.toLowerCase()}%`; params.push(s, s, s); }
    const users = db.all(`SELECT * FROM users WHERE ${where.join(' AND ')} ORDER BY name`, ...params);
    return { learners: users.map((u) => ({ ...summary(u), at_risk: atRisk(summary(u)) })) };
  });

  app.get('/api/admin/learners/:id', { preHandler: requireStaff }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const u = db.get('SELECT * FROM users WHERE id = ?', id);
    if (!u) return reply.code(404).send({ error: 'User not found' });
    const session = activeSession(db, id);
    const states = session ? moduleStates(db, id, session.module_ids) : [];
    const days = db.all(
      `SELECT date(created_at) day, round(sum(seconds) / 60.0) minutes FROM activity WHERE user_id = ? AND created_at >= datetime('now','-30 days') GROUP BY 1 ORDER BY 1`, id);
    return {
      user: { ...summary(u), motivation: u.motivation, status_reason: u.status_reason, status_changed_at: u.status_changed_at, consent_at: u.consent_at },
      session: session ? { plan_id: session.plan_id, plan_name: session.plan_name, with_sql: session.with_sql, started_at: session.started_at, target_date: session.target_date, weekly_hours: session.weekly_hours, starting_point: session.starting_point } : null,
      modules: states.map((s) => ({ id: s.id, ord: s.ord, phase: s.phase, title: s.title, status: s.status, pct: s.pct, lessons: s.lessons, labs: s.labs, quiz: s.quiz })),
      labs: db.all(
        `SELECT s.lab_id, l.title, s.status, s.attempts, s.started_at, s.completed_at, s.step_state, l.data FROM lab_sessions s JOIN labs l ON l.id = s.lab_id WHERE s.user_id = ? ORDER BY s.id DESC`, id)
        .map((r) => { const st = json.parse<Record<string, any>>(r.step_state, {}); const steps = json.parse<any>(r.data, {}).steps ?? []; return { lab_id: r.lab_id, title: r.title, status: r.status, attempts: r.attempts, started_at: r.started_at, completed_at: r.completed_at, steps_passed: steps.filter((x: any) => st[x.id]?.status === 'passed').length, steps_total: steps.length }; }),
      quizzes: db.all("SELECT a.id, coalesce('Quiz · ' || m.title, q.title) title, a.score_pct, a.passed, a.correct, a.total, a.duration_s, a.submitted_at FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id LEFT JOIN modules m ON m.id = q.module_id WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 50", id),
      mocks: db.all('SELECT m.id, e.title, m.mode, m.score_pct, m.passed, m.submitted_at, m.domain_scores FROM mock_attempts m JOIN mock_exams e ON e.id = m.mock_exam_id WHERE m.user_id = ? AND m.submitted_at IS NOT NULL ORDER BY m.id DESC', id)
        .map((m) => ({ ...m, domain_scores: json.parse(m.domain_scores, {}) })),
      certification: session ? certification(db, id, session.module_ids) : null,
      skills: session ? skillsMastery(db, id, session.module_ids) : [],
      errors: {
        open: Number(db.get('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL', id)!.n),
        resolved: Number(db.get('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NOT NULL', id)!.n),
        by_skill: db.all(
          `SELECT s.name, count(*) n, sum(CASE WHEN e.resolved_at IS NULL THEN 1 ELSE 0 END) open FROM error_notebook e
           JOIN question_skills qs ON qs.question_id = e.question_id JOIN skills s ON s.id = qs.skill_id WHERE e.user_id = ? GROUP BY s.id ORDER BY open DESC, n DESC LIMIT 8`, id),
      },
      stats: learningStats(db, id),
      time_by_day: days,
      activity: db.all("SELECT kind, label, created_at FROM activity WHERE user_id = ? AND kind <> 'heartbeat' ORDER BY id DESC LIMIT 40", id),
      audit: db.all('SELECT actor_email, action, details, created_at FROM audit_log WHERE target_user_id = ? ORDER BY id DESC LIMIT 40', id).map((a) => ({ ...a, details: json.parse(a.details, {}) })),
      workspace_id: db.get('SELECT id FROM workspaces WHERE user_id = ?', id)?.id ?? null,
      badges: badgesFor(db, id).filter((x) => x.earned_at),
      feedback: db.get('SELECT rating, comment, updated_at FROM training_feedback WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1', id) ?? null,
    };
  });

  /** Plan, cohort and role changes. */
  app.patch('/api/admin/learners/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const u = db.get('SELECT * FROM users WHERE id = ?', id);
    if (!u) return reply.code(404).send({ error: 'User not found' });
    const { plan_id, cohort_id, role, sql } = (req.body ?? {}) as { plan_id?: string; cohort_id?: number | null; role?: string; sql?: boolean };
    if (role !== undefined) {
      if (!['learner', 'trainer', 'admin'].includes(role)) return reply.code(400).send({ error: 'Invalid role' });
      if (id === req.user!.id && role !== 'admin') return reply.code(400).send({ error: 'You cannot remove your own admin role' });
      db.run('UPDATE users SET role = ? WHERE id = ?', role, id);
      audit(db, actorOf(req), 'account.role_changed', { id, email: u.email }, { from: u.role, to: role });
    }
    if (cohort_id !== undefined) {
      if (cohort_id !== null && !db.get('SELECT id FROM cohorts WHERE id = ?', cohort_id)) return reply.code(400).send({ error: 'Unknown cohort' });
      db.run('UPDATE users SET cohort_id = ? WHERE id = ?', cohort_id, id);
      audit(db, actorOf(req), 'account.cohort_changed', { id, email: u.email }, { cohort: cohortName(cohort_id) });
    }
    if (plan_id) {
      try { startLearningSession(db, id, plan_id, typeof sql === 'boolean' ? { sql } : {}); } catch (e) { return reply.code(400).send({ error: (e as Error).message }); }
      audit(db, actorOf(req), 'account.plan_changed', { id, email: u.email }, { plan_id });
    }
    return { user: summary(db.get('SELECT * FROM users WHERE id = ?', id)) };
  });

  app.post('/api/admin/learners/:id/status', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const { status, reason, notify = true } = (req.body ?? {}) as { status?: string; reason?: string; notify?: boolean };
    const u = db.get('SELECT * FROM users WHERE id = ?', id);
    if (!u) return reply.code(404).send({ error: 'User not found' });
    if (!['active', 'suspended'].includes(String(status))) return reply.code(400).send({ error: 'Status must be active or suspended' });
    if (id === req.user!.id) return reply.code(400).send({ error: 'You cannot change your own status' });
    if (u.status === status) return { ok: true };
    db.run("UPDATE users SET status = ?, status_reason = ?, status_changed_at = datetime('now'), status_changed_by = ? WHERE id = ?", String(status), reason?.trim() || null, req.user!.id, id);
    if (status === 'suspended') {
      db.run('DELETE FROM auth_sessions WHERE user_id = ?', id);
      const ws = db.get('SELECT id FROM workspaces WHERE user_id = ?', id)?.id;
      if (ws) workspace.stop(ws).catch(() => {});
    }
    audit(db, actorOf(req), status === 'suspended' ? 'account.suspended' : 'account.reactivated', { id, email: u.email }, { reason: reason?.trim() || null, notified: !!notify });
    if (notify) {
      const approving = status !== 'suspended' && u.status === 'pending';
      enqueueEmail(db, u.email, status === 'suspended' ? 'suspended' : (approving ? 'approved' : 'reactivated'), toLocale(u.locale), { name: u.name, email: u.email, reason: reason?.trim() || null,
        ...(approving ? { link: resetLink(createResetToken(db, id, req.user!.id, WELCOME_DAYS * 24 * 60)), days: WELCOME_DAYS } : {}) });
    }
    processOutbox(db).catch(() => {});
    return { ok: true };
  });

  // ── GDPR ──────────────────────────────────────────────────────
  app.get('/api/admin/learners/:id/export', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const data = exportUserData(db, id);
    if (!data) return reply.code(404).send({ error: 'User not found' });
    audit(db, actorOf(req), 'data.exported', { id, email: data.account.email });
    reply.header('content-disposition', `attachment; filename="learndbt-user-${id}.json"`);
    return data;
  });

  app.delete('/api/admin/learners/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const u = db.get('SELECT * FROM users WHERE id = ?', id);
    if (!u) return reply.code(404).send({ error: 'User not found' });
    if (id === req.user!.id) return reply.code(400).send({ error: 'Use your own settings page to delete your account' });
    audit(db, actorOf(req), 'account.deleted', { id, email: u.email });
    const r = await deleteUserData(db, id);
    return { ok: true, ...r };
  });

  // ── Cohorts ───────────────────────────────────────────────────
  app.get('/api/admin/cohorts', { preHandler: requireStaff }, async () => {
    const cohorts = db.all('SELECT * FROM cohorts ORDER BY coalesce(start_date, created_at) DESC');
    return {
      cohorts: cohorts.map((c) => {
        const members = db.all("SELECT * FROM users WHERE cohort_id = ? AND status = 'active'", c.id).map(summary);
        return {
          ...c, members: members.length,
          avg_progress: members.length ? Math.round(members.reduce((a, m) => a + m.pct, 0) / members.length) : null,
          avg_readiness: members.filter((m) => m.readiness !== null).length ? Math.round(members.reduce((a, m) => a + (m.readiness ?? 0), 0) / members.filter((m) => m.readiness !== null).length) : null,
          active_7d: members.filter((m) => daysSince(m.last_activity_at) <= 7).length,
        };
      }),
    };
  });

  const cohortBody = (req: FastifyRequest, reply: FastifyReply) => {
    const b = (req.body ?? {}) as { name?: string; description?: string; start_date?: string | null; end_date?: string | null };
    if (b.name !== undefined && b.name.trim().length < 2) { reply.code(400).send({ error: 'Name too short' }); return null; }
    for (const d of [b.start_date, b.end_date]) if (d && !DATE.test(d)) { reply.code(400).send({ error: 'Dates must be YYYY-MM-DD' }); return null; }
    return b;
  };
  app.post('/api/admin/cohorts', { preHandler: requireAdmin }, async (req, reply) => {
    const b = cohortBody(req, reply); if (!b) return;
    if (!b.name) return reply.code(400).send({ error: 'Name is required' });
    try {
      const r = db.run('INSERT INTO cohorts (name, description, start_date, end_date) VALUES (?,?,?,?)', b.name.trim(), b.description?.trim() ?? '', b.start_date || null, b.end_date || null);
      audit(db, actorOf(req), 'cohort.created', null, { name: b.name.trim() });
      return { cohort: db.get('SELECT * FROM cohorts WHERE id = ?', Number(r.lastInsertRowid)) };
    } catch { return reply.code(409).send({ error: 'A cohort with this name already exists' }); }
  });
  app.patch('/api/admin/cohorts/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const c = db.get('SELECT * FROM cohorts WHERE id = ?', id);
    if (!c) return reply.code(404).send({ error: 'Cohort not found' });
    const b = cohortBody(req, reply); if (!b) return;
    db.run('UPDATE cohorts SET name = ?, description = ?, start_date = ?, end_date = ? WHERE id = ?',
      b.name?.trim() ?? c.name, b.description?.trim() ?? c.description, b.start_date !== undefined ? b.start_date || null : c.start_date, b.end_date !== undefined ? b.end_date || null : c.end_date, id);
    return { cohort: db.get('SELECT * FROM cohorts WHERE id = ?', id) };
  });
  app.delete('/api/admin/cohorts/:id', { preHandler: requireAdmin }, async (req) => {
    const id = Number((req.params as any).id);
    const c = db.get('SELECT name FROM cohorts WHERE id = ?', id);
    db.run('UPDATE users SET cohort_id = NULL WHERE cohort_id = ?', id);
    db.run('DELETE FROM cohorts WHERE id = ?', id);
    if (c) audit(db, actorOf(req), 'cohort.deleted', null, { name: c.name });
    return { ok: true };
  });

  // ── Audit log ─────────────────────────────────────────────────
  app.get('/api/admin/audit', { preHandler: requireAdmin }, async (req) => {
    const q = req.query as { limit?: string; offset?: string; action?: string };
    const limit = Math.min(200, Number(q.limit) || 100);
    const offset = Math.max(0, Number(q.offset) || 0);
    const rows = q.action
      ? db.all('SELECT * FROM audit_log WHERE action LIKE ? ORDER BY id DESC LIMIT ? OFFSET ?', `${q.action}%`, limit, offset)
      : db.all('SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?', limit, offset);
    return { entries: rows.map((r) => ({ ...r, details: json.parse(r.details, {}) })), total: Number(db.get('SELECT count(*) n FROM audit_log')!.n) };
  });

  // ── Emails ────────────────────────────────────────────────────
  app.get('/api/admin/emails', { preHandler: requireAdmin }, async () => ({
    smtp: { configured: smtpConfigured(), host: config.smtp.host || null, port: config.smtp.port, user: config.smtp.user || null, from: config.mailFrom, reply_to: config.mailReplyTo || null, admin_notify: config.adminNotifyEmail || null },
    emails: db.all('SELECT id, to_addr, template, locale, subject, status, attempts, last_error, created_at, sent_at FROM email_outbox ORDER BY id DESC LIMIT 200'),
  }));

  app.post('/api/admin/emails/test', { preHandler: requireAdmin }, async (req, reply) => {
    const to = String((req.body as any)?.to ?? req.user!.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return reply.code(400).send({ error: 'Invalid email address' });
    if (!smtpConfigured()) return reply.code(409).send({ error: 'SMTP is not configured: add SMTP_HOST, SMTP_USER and SMTP_PASSWORD to .env' });
    const r = await sendNow(db, to, 'test', 'fr', {});
    audit(db, actorOf(req), 'email.test', null, { to, ok: r.ok });
    return r;
  });

  app.post('/api/admin/emails/:id/retry', { preHandler: requireAdmin }, async (req) => {
    const id = Number((req.params as any).id);
    db.run("UPDATE email_outbox SET status = 'pending', next_attempt_at = datetime('now') WHERE id = ? AND status <> 'sent'", id);
    await processOutbox(db).catch(() => 0);
    return { email: db.get('SELECT id, status, attempts, last_error, sent_at FROM email_outbox WHERE id = ?', id) };
  });
}
