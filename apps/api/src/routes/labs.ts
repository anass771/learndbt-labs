import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireUser, signWorkspaceToken } from '../auth.js';
import { config } from '../config.js';
import { logActivity } from '../services/analytics.js';
import { evaluateAchievements } from '../services/achievements.js';
import { celebrate } from '../services/celebrations.js';
import { profileFor, workspace, workspaceIdFor, WorkspaceUnavailable } from '../services/workspaceClient.js';

interface Step { id: string; title: string; instructions: string; checks: any[]; hints?: string[] }
interface LabRec {
  id: string; module_id: string; module_title: string; title: string; difficulty: string; minutes: number; is_capstone: number; version: number;
  data: { context: string; objective: string; setup: any; steps: Step[] };
}
interface StepState { status: 'passed' | 'failed'; checks: { ok: boolean; label: string; message: string }[]; validated_at: string }

export function labRoutes(app: FastifyInstance, db: Db) {
  const loadLab = (id: string): LabRec | undefined => {
    const lab = db.get('SELECT l.*, m.title module_title, m.phase FROM labs l JOIN modules m ON m.id = l.module_id WHERE l.id = ?', id);
    if (!lab) return undefined;
    return { ...lab, data: json.parse<{ context: string; objective: string; setup: any; steps: Step[] }>(lab.data, { context: '', objective: '', setup: {}, steps: [] }) };
  };
  const labSession = (uid: number, labId: string): undefined | { id: number; status: string; started_at: string; completed_at: string | null; attempts: number; step_state: Record<string, StepState>; hints_revealed: Record<string, number> } => {
    const s = db.get('SELECT * FROM lab_sessions WHERE user_id = ? AND lab_id = ?', uid, labId);
    return s ? { ...s, step_state: json.parse<Record<string, StepState>>(s.step_state, {}), hints_revealed: json.parse<Record<string, number>>(s.hints_revealed, {}) } : undefined;
  };

  const publicLab = (lab: LabRec, s: ReturnType<typeof labSession>) => {
    const steps = lab.data.steps.map((st, i) => {
      const state = s?.step_state[st.id];
      const prevPassed = lab.data.steps.slice(0, i).every((p) => s?.step_state[p.id]?.status === 'passed');
      const revealed = s?.hints_revealed[st.id] ?? 0;
      return {
        id: st.id, title: st.title, instructions: st.instructions,
        checks: st.checks.map((c, j) => ({ label: c.label ?? c.type, ...(state?.checks[j] ? { ok: state.checks[j].ok, message: state.checks[j].message } : {}) })),
        status: state?.status === 'passed' ? 'passed' : state?.status === 'failed' ? 'failed' : prevPassed ? 'current' : 'locked',
        hints: (st.hints ?? []).slice(0, revealed), hints_total: (st.hints ?? []).length, validated_at: state?.validated_at ?? null,
      };
    });
    const skills = db.all('SELECT s.id, s.name FROM lab_skills ls JOIN skills s ON s.id = ls.skill_id WHERE ls.lab_id = ?', lab.id);
    return {
      lab: {
        id: lab.id, title: lab.title, difficulty: lab.difficulty, minutes: lab.minutes, module_id: lab.module_id, module_title: lab.module_title,
        is_capstone: !!lab.is_capstone, context: lab.data.context, objective: lab.data.objective, skills, path: `labs/${lab.id}`,
      },
      session: s ? { status: s.status, started_at: s.started_at, completed_at: s.completed_at, attempts: s.attempts } : null,
      steps,
      progress: { passed: steps.filter((x) => x.status === 'passed').length, total: steps.length },
    };
  };

  app.get('/api/labs', { preHandler: requireUser }, async (req) => ({
    labs: db.all(
      `SELECT l.id, l.title, l.difficulty, l.minutes, l.module_id, m.title module_title, l.is_capstone, coalesce(s.status, 'not_started') status
       FROM labs l JOIN modules m ON m.id = l.module_id LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ? ORDER BY m.ord, l.ord`, req.user!.id),
  }));

  app.get('/api/labs/:id', { preHandler: requireUser }, async (req, reply) => {
    const lab = loadLab((req.params as any).id);
    if (!lab) return reply.code(404).send({ error: 'Lab not found' });
    const note = db.get("SELECT body FROM notes WHERE user_id = ? AND ref_type = 'lab' AND ref_id = ?", req.user!.id, lab.id);
    return { ...publicLab(lab, labSession(req.user!.id, lab.id)), note: note?.body ?? '' };
  });

  app.post('/api/labs/:id/start', { preHandler: requireUser }, async (req, reply) => {
    const lab = loadLab((req.params as any).id);
    if (!lab) return reply.code(404).send({ error: 'Lab not found' });
    const uid = req.user!.id;
    const ws = workspaceIdFor(db, uid);
    try {
      await workspace.ensure(ws, profileFor(db, uid));
      const res = await workspace.setupLab(ws, lab.id, lab.data.setup);
      db.run(`INSERT INTO lab_sessions (user_id, lab_id, lab_version) VALUES (?,?,?) ON CONFLICT (user_id, lab_id) DO NOTHING`, uid, lab.id, lab.version);
      db.run("UPDATE workspaces SET last_active_at = datetime('now') WHERE id = ?", ws);
      if (res.created) logActivity(db, uid, 'lab_started', lab.id, `Started lab: ${lab.title}`);
      return { ...publicLab(lab, labSession(uid, lab.id)), setup_log: res.log };
    } catch (e) {
      const code = e instanceof WorkspaceUnavailable ? 503 : 500;
      return reply.code(code).send({ error: (e as Error).message });
    }
  });

  app.post('/api/labs/:id/reset', { preHandler: requireUser }, async (req, reply) => {
    const lab = loadLab((req.params as any).id);
    if (!lab) return reply.code(404).send({ error: 'Lab not found' });
    const uid = req.user!.id;
    try {
      await workspace.resetLab(workspaceIdFor(db, uid), lab.id, lab.data.setup);
    } catch (e) {
      return reply.code(e instanceof WorkspaceUnavailable ? 503 : 500).send({ error: (e as Error).message });
    }
    db.run("UPDATE lab_sessions SET step_state = '{}', status = 'in_progress', completed_at = NULL WHERE user_id = ? AND lab_id = ?", uid, lab.id);
    return publicLab(lab, labSession(uid, lab.id));
  });

  app.post('/api/labs/:id/validate', { preHandler: requireUser }, async (req, reply) => {
    const lab = loadLab((req.params as any).id);
    if (!lab) return reply.code(404).send({ error: 'Lab not found' });
    const uid = req.user!.id;
    const s = labSession(uid, lab.id);
    if (!s) return reply.code(409).send({ error: 'Start the lab first' });
    const stepId = (req.body as any)?.step_id as string | undefined;
    const idx = stepId ? lab.data.steps.findIndex((x) => x.id === stepId) : lab.data.steps.findIndex((x) => s.step_state[x.id]?.status !== 'passed');
    if (idx < 0) return { ...publicLab(lab, s), completed: s.status === 'completed' };
    // Steps (and capstone milestones) are validated in order; earlier steps can always be re-validated.
    const blocked = lab.data.steps.slice(0, idx).find((x) => s.step_state[x.id]?.status !== 'passed');
    if (blocked) return reply.code(409).send({ error: `Validate "${blocked.title}" first` });
    const step = lab.data.steps[idx];
    let results;
    try {
      results = (await workspace.validate(workspaceIdFor(db, uid), lab.id, step.checks)).results;
    } catch (e) {
      return reply.code(e instanceof WorkspaceUnavailable ? 503 : 500).send({ error: (e as Error).message });
    }
    const passed = results.every((r) => r.ok);
    s.step_state[step.id] = { status: passed ? 'passed' : 'failed', checks: results, validated_at: new Date().toISOString() };
    const allPassed = lab.data.steps.every((x) => s.step_state[x.id]?.status === 'passed');
    db.run(`UPDATE lab_sessions SET step_state = ?, attempts = attempts + 1, status = ?, completed_at = CASE WHEN ? THEN coalesce(completed_at, datetime('now')) ELSE completed_at END
            WHERE id = ?`, json.str(s.step_state), allPassed ? 'completed' : 'in_progress', allPassed ? 1 : 0, s.id);
    logActivity(db, uid, allPassed && s.status !== 'completed' ? 'lab_completed' : 'lab_validated', lab.id,
      allPassed ? `Completed lab: ${lab.title}` : `${step.title}: ${passed ? 'passed' : 'not yet'}`);
    const achievements = allPassed ? evaluateAchievements(db, uid) : [];
    const celebrations = allPassed ? celebrate(db, uid, { type: 'lab', id: lab.id }) : [];
    return { ...publicLab(lab, labSession(uid, lab.id)), step_id: step.id, step_passed: passed, completed: allPassed, achievements, celebrations };
  });

  app.post('/api/labs/:id/hints/:step', { preHandler: requireUser }, async (req, reply) => {
    const { id, step } = req.params as { id: string; step: string };
    const lab = loadLab(id);
    const st = lab?.data.steps.find((x) => x.id === step);
    if (!lab || !st) return reply.code(404).send({ error: 'Step not found' });
    const uid = req.user!.id;
    const s = labSession(uid, id);
    if (!s) return reply.code(409).send({ error: 'Start the lab first' });
    const level = Math.min((s.hints_revealed[step] ?? 0) + 1, (st.hints ?? []).length);
    s.hints_revealed[step] = level;
    db.run('UPDATE lab_sessions SET hints_revealed = ? WHERE id = ?', json.str(s.hints_revealed), s.id);
    return { level, hints: (st.hints ?? []).slice(0, level), total: (st.hints ?? []).length };
  });

  // ── Workspace access token (browser → workspace service) ──────
  app.post('/api/workspace/token', { preHandler: requireUser }, async (req) => {
    const ws = workspaceIdFor(db, req.user!.id);
    db.run("UPDATE workspaces SET last_active_at = datetime('now') WHERE id = ?", ws);
    let status: any = null;
    try { status = await workspace.ensure(ws, profileFor(db, req.user!.id)); } catch (e) { status = { status: 'unavailable', error: (e as Error).message }; }
    return { token: signWorkspaceToken({ uid: req.user!.id, ws }), url: config.workspacePublicUrl, workspace_id: ws, status };
  });

  // ── VS Code (code-server) ────────────────────────────────────
  /** Returns a one-time entry URL into the learner's VS Code, optionally opened on a lab folder. */
  app.post('/api/workspace/ide', { preHandler: requireUser }, async (req, reply) => {
    const uid = req.user!.id;
    const labId = (req.body as any)?.lab_id as string | undefined;
    if (labId && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(labId)) return reply.code(400).send({ error: 'Invalid lab id' });
    const ws = workspaceIdFor(db, uid);
    try {
      const r = await workspace.ensure(ws, profileFor(db, uid));
      if (!r.ide) return reply.code(501).send({ error: 'VS Code is not available with the current workspace driver' });
      db.run("UPDATE workspaces SET last_active_at = datetime('now') WHERE id = ?", ws);
      const token = signWorkspaceToken({ uid, ws }, 12 * 3600);
      const folder = labId ? `labs/${labId}` : '';
      return { url: `${config.idePublicUrl}/${ws}/__open?token=${encodeURIComponent(token)}&folder=${encodeURIComponent(folder)}`, workspace_id: ws, start_seconds: r.seconds };
    } catch (e) {
      return reply.code(e instanceof WorkspaceUnavailable ? 503 : 500).send({ error: (e as Error).message });
    }
  });

  app.get('/api/workspace/state', { preHandler: requireUser }, async (req, reply) => {
    try { return await workspace.state(workspaceIdFor(db, req.user!.id)); } catch (e) { return reply.code(503).send({ error: (e as Error).message }); }
  });

  /** Restart from the latest image (files and settings kept). */
  app.post('/api/workspace/restart', { preHandler: requireUser }, async (req, reply) => {
    try { await workspace.restart(workspaceIdFor(db, req.user!.id), profileFor(db, req.user!.id)); return { ok: true }; }
    catch (e) { return reply.code(503).send({ error: (e as Error).message }); }
  });

  /** "Réinitialiser" (D13): VS Code settings back to the course defaults, files kept (previous settings archived). */
  app.post('/api/workspace/reset-settings', { preHandler: requireUser }, async (req, reply) => {
    try { await workspace.resetSettings(workspaceIdFor(db, req.user!.id), profileFor(db, req.user!.id)); logActivity(db, req.user!.id, 'workspace_reset', null, 'Reset VS Code settings'); return { ok: true }; }
    catch (e) { return reply.code(503).send({ error: (e as Error).message }); }
  });
}
