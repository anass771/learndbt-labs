/**
 * Admin API: config-driven CRUD for every content entity, with versioning.
 * Each update stores a snapshot of the previous state in content_versions,
 * and any snapshot can be restored. No code change is needed to edit content.
 */
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { json } from '../db.js';
import { requireAdmin, requireStaff, signWorkspaceToken } from '../auth.js';
import { config } from '../config.js';
import { logActivity } from '../services/analytics.js';
import { profileFor, workspace, workspaceIdFor, WorkspaceUnavailable } from '../services/workspaceClient.js';
import { audit } from '../services/audit.js';
import { enqueueEmail, smtpConfigured, toLocale } from '../services/mailer.js';
import { createResetToken, RESET_MINUTES, resetLink } from '../services/password-reset.js';

type FieldType = 'text' | 'textarea' | 'markdown' | 'number' | 'boolean' | 'json' | 'select';
interface Field { name: string; type: FieldType; label?: string; options?: string[]; ref?: string; required?: boolean }
interface Relation { table: string; fk: string; other: string; ref: string }
interface Entity {
  table: string; label: string; fields: Field[]; relations?: Record<string, Relation>;
  versioned?: boolean; order: string; list: string[]; filter?: string;
}

export const ENTITIES: Record<string, Entity> = {
  plans: {
    table: 'training_plans', label: 'Training plans', order: 'ord', list: ['id', 'name', 'pace', 'weekly_hours'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'name', type: 'text', required: true }, { name: 'tagline', type: 'text', required: true },
      { name: 'description', type: 'textarea', required: true }, { name: 'pace', type: 'select', options: ['relaxed', 'standard', 'fast', 'self'] },
      { name: 'weekly_hours', type: 'number' }, { name: 'certification', type: 'boolean' }, { name: 'is_custom', type: 'boolean' }, { name: 'ord', type: 'number' },
    ],
    relations: { modules: { table: 'plan_modules', fk: 'plan_id', other: 'module_id', ref: 'modules' } },
  },
  modules: {
    table: 'modules', label: 'Modules', order: 'ord', versioned: true, list: ['id', 'phase', 'title', 'level', 'status'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'phase', type: 'number', required: true }, { name: 'ord', type: 'number', required: true },
      { name: 'title', type: 'text', required: true }, { name: 'summary', type: 'textarea', required: true },
      { name: 'level', type: 'select', options: ['beginner', 'intermediate', 'advanced'] }, { name: 'minutes', type: 'number' },
      { name: 'is_capstone', type: 'boolean' }, { name: 'status', type: 'select', options: ['published', 'draft'] },
      { name: 'data', type: 'json', label: 'Intro & PDF chapters (JSON)' },
    ],
    relations: {
      skills: { table: 'module_skills', fk: 'module_id', other: 'skill_id', ref: 'skills' },
      objectives: { table: 'module_objectives', fk: 'module_id', other: 'objective_id', ref: 'objectives' },
    },
  },
  lessons: {
    table: 'lessons', label: 'Lessons', order: 'module_id, ord', versioned: true, list: ['id', 'module_id', 'title', 'kind'], filter: 'module_id',
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'module_id', type: 'select', ref: 'modules', required: true }, { name: 'ord', type: 'number' },
      { name: 'kind', type: 'select', options: ['course', 'demo'] }, { name: 'title', type: 'text', required: true }, { name: 'minutes', type: 'number' },
      { name: 'body_md', type: 'markdown', label: 'Content (Markdown)', required: true },
    ],
  },
  labs: {
    table: 'labs', label: 'Labs', order: 'module_id, ord', versioned: true, list: ['id', 'module_id', 'title', 'difficulty'], filter: 'module_id',
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'module_id', type: 'select', ref: 'modules', required: true }, { name: 'ord', type: 'number' },
      { name: 'title', type: 'text', required: true }, { name: 'difficulty', type: 'select', options: ['beginner', 'intermediate', 'advanced'] },
      { name: 'minutes', type: 'number' }, { name: 'is_capstone', type: 'boolean' },
      { name: 'data', type: 'json', label: 'Context, objective, setup & steps (JSON)' },
    ],
    relations: { skills: { table: 'lab_skills', fk: 'lab_id', other: 'skill_id', ref: 'skills' } },
  },
  quizzes: {
    table: 'quizzes', label: 'Quizzes', order: 'module_id', versioned: true, list: ['id', 'module_id', 'title', 'pass_score'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'module_id', type: 'select', ref: 'modules' }, { name: 'title', type: 'text', required: true },
      { name: 'pass_score', type: 'number' }, { name: 'kind', type: 'select', options: ['module', 'bank'] },
    ],
  },
  questions: {
    table: 'questions', label: 'Questions', order: 'quiz_id, ord', versioned: true, list: ['id', 'quiz_id', 'type', 'prompt'], filter: 'quiz_id',
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'quiz_id', type: 'select', ref: 'quizzes', required: true }, { name: 'ord', type: 'number' },
      { name: 'type', type: 'select', options: ['single', 'multiple', 'true_false', 'scenario', 'code', 'domc', 'hotspot', 'ordering', 'matching', 'fill'] },
      { name: 'prompt', type: 'textarea', required: true }, { name: 'code', type: 'textarea' },
      { name: 'options', type: 'json', label: 'Options (JSON array)' },
      { name: 'answer', type: 'json', label: 'Answer (JSON array): option indexes; domc 1/0 per option; ordering = indexes in the right order; matching = right-hand index per option' },
      { name: 'extra', type: 'json', label: 'Extra (JSON): matching {"right": [...]}, fill {"blanks": [["accepted", "alternative"], ...]}' },
      { name: 'explanation', type: 'textarea' },
    ],
    relations: {
      skills: { table: 'question_skills', fk: 'question_id', other: 'skill_id', ref: 'skills' },
      objectives: { table: 'question_objectives', fk: 'question_id', other: 'objective_id', ref: 'objectives' },
    },
  },
  mock_exams: {
    table: 'mock_exams', label: 'Mock exams', order: 'id', list: ['id', 'title', 'num_questions', 'time_limit_minutes'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'title', type: 'text', required: true }, { name: 'description', type: 'textarea' },
      { name: 'num_questions', type: 'number' }, { name: 'time_limit_minutes', type: 'number' }, { name: 'pass_score', type: 'number' }, { name: 'seed', type: 'number' },
      { name: 'question_ids', type: 'json', label: 'Fixed question ids (JSON array, in order) — empty = drawn from the bank' },
    ],
  },
  domains: {
    table: 'cert_domains', label: 'Certification domains', order: 'ord', list: ['id', 'code', 'name', 'weight', 'guide_version'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'code', type: 'text' }, { name: 'name', type: 'text', required: true },
      { name: 'weight', type: 'number' }, { name: 'guide_version', type: 'text', required: true }, { name: 'ord', type: 'number' },
    ],
  },
  objectives: {
    table: 'cert_objectives', label: 'Certification objectives', order: 'domain_id, ord', list: ['id', 'domain_id', 'text'], filter: 'domain_id',
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'domain_id', type: 'select', ref: 'domains', required: true },
      { name: 'text', type: 'textarea', required: true }, { name: 'ord', type: 'number' },
    ],
  },
  skills: {
    table: 'skills', label: 'Skills', order: 'category, name', list: ['id', 'name', 'category'],
    fields: [
      { name: 'id', type: 'text', required: true }, { name: 'name', type: 'text', required: true },
      { name: 'category', type: 'select', options: ['fundamentals', 'dbt', 'quality', 'production'] }, { name: 'description', type: 'textarea' },
    ],
  },
};

const IDENT = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

export function adminRoutes(app: FastifyInstance, db: Db) {
  // Own keys only: a name such as "constructor" in the URL is an unknown entity (404), not an Object method.
  const entity = (name: string): Entity | undefined => (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : undefined);

  const hydrate = (e: Entity, row: any) => {
    const out: any = { ...row };
    for (const f of e.fields) {
      if (f.type === 'json') out[f.name] = json.parse(row[f.name], null);
      if (f.type === 'boolean') out[f.name] = !!row[f.name];
    }
    for (const [key, rel] of Object.entries(e.relations ?? {})) {
      out[key] = db.all(`SELECT ${rel.other} v FROM ${rel.table} WHERE ${rel.fk} = ?${rel.table === 'plan_modules' ? ' ORDER BY ord' : ''}`, row.id).map((r) => r.v);
    }
    return out;
  };

  const write = (e: Entity, id: string, body: any, isNew: boolean) => {
    const values: Record<string, any> = {};
    for (const f of e.fields) {
      if (!(f.name in body)) continue;
      let v = body[f.name];
      if (f.type === 'json') v = json.str(typeof v === 'string' ? JSON.parse(v) : v);
      else if (f.type === 'boolean') v = v ? 1 : 0;
      else if (f.type === 'number') v = v === '' || v === null ? null : Number(v);
      else if (v !== null) v = String(v);
      values[f.name] = v;
    }
    for (const f of e.fields) if (f.required && isNew && (values[f.name] === undefined || values[f.name] === '')) throw new Error(`${f.name} is required`);
    if (isNew) {
      const cols = Object.keys(values);
      db.run(`INSERT INTO ${e.table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...Object.values(values));
    } else {
      delete values.id;
      const cols = Object.keys(values);
      const versionSql = e.versioned ? ', version = version + 1' : '';
      const updatedSql = ['modules', 'lessons', 'labs'].includes(e.table) ? ", updated_at = datetime('now')" : '';
      if (cols.length || versionSql) db.run(`UPDATE ${e.table} SET ${cols.map((c) => `${c} = ?`).concat([]).join(', ') || 'id = id'}${versionSql}${updatedSql} WHERE id = ?`, ...Object.values(values), id);
    }
    for (const [key, rel] of Object.entries(e.relations ?? {})) {
      if (!Array.isArray(body[key])) continue;
      db.run(`DELETE FROM ${rel.table} WHERE ${rel.fk} = ?`, id);
      [...new Set(body[key] as string[])].forEach((v, i) => {
        if (rel.table === 'plan_modules') db.run(`INSERT INTO plan_modules (plan_id, module_id, ord) VALUES (?,?,?)`, id, v, i);
        else db.run(`INSERT INTO ${rel.table} (${rel.fk}, ${rel.other}) VALUES (?,?)`, id, v);
      });
    }
  };

  app.get('/api/admin/meta', { preHandler: requireAdmin }, async () => ({
    entities: Object.fromEntries(Object.entries(ENTITIES).map(([k, e]) => [k, { label: e.label, fields: e.fields, relations: Object.fromEntries(Object.entries(e.relations ?? {}).map(([rk, r]) => [rk, r.ref])), list: e.list, filter: e.filter ?? null, versioned: !!e.versioned }])),
  }));

  app.get('/api/admin/stats', { preHandler: requireAdmin }, async () => {
    const n = (sql: string) => Number(db.get(sql)?.n ?? 0);
    return {
      users: n('SELECT count(*) n FROM users'), active_7d: n("SELECT count(DISTINCT user_id) n FROM activity WHERE created_at >= datetime('now','-7 days')"),
      sessions: n("SELECT count(*) n FROM learning_sessions WHERE status='active'"),
      labs_completed: n("SELECT count(*) n FROM lab_sessions WHERE status='completed'"), quiz_attempts: n('SELECT count(*) n FROM quiz_attempts'),
      mock_attempts: n('SELECT count(*) n FROM mock_attempts WHERE submitted_at IS NOT NULL'),
      avg_quiz: db.get('SELECT round(avg(score_pct)) a FROM quiz_attempts')?.a ?? null,
      content: { modules: n('SELECT count(*) n FROM modules'), lessons: n('SELECT count(*) n FROM lessons'), labs: n('SELECT count(*) n FROM labs'), questions: n('SELECT count(*) n FROM questions') },
      plans: db.all('SELECT tp.name, count(ls.id) n FROM training_plans tp LEFT JOIN learning_sessions ls ON ls.plan_id = tp.id AND ls.status = \'active\' GROUP BY tp.id ORDER BY tp.ord'),
      hardest_questions: db.all(
        `SELECT q.id, q.prompt, count(*) answers, round(100.0 * sum(a.is_correct) / count(*)) pct FROM answers a JOIN questions q ON q.id = a.question_id
         GROUP BY q.id HAVING count(*) >= 1 ORDER BY pct ASC, answers DESC LIMIT 6`),
      recent_versions: db.all('SELECT v.entity, v.entity_id, v.version, v.created_at, u.name author FROM content_versions v LEFT JOIN users u ON u.id = v.author_id ORDER BY v.id DESC LIMIT 8'),
    };
  });

  app.get('/api/admin/users', { preHandler: requireStaff }, async () => ({
    users: db.all(
      `SELECT u.id, u.email, u.name, u.role, u.created_at, u.last_seen_at, tp.name plan,
        (SELECT count(*) FROM lab_sessions s WHERE s.user_id = u.id AND s.status='completed') labs_completed,
        (SELECT round(avg(score_pct)) FROM quiz_attempts a WHERE a.user_id = u.id) avg_score,
        (SELECT count(*) FROM user_progress p WHERE p.user_id = u.id AND p.item_type='lesson' AND p.status='completed') lessons_completed,
        (SELECT w.id FROM workspaces w WHERE w.user_id = u.id) workspace_id
       FROM users u LEFT JOIN learning_sessions ls ON ls.user_id = u.id AND ls.status='active' LEFT JOIN training_plans tp ON tp.id = ls.plan_id
       ORDER BY u.id`),
  }));

  app.patch('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const { role } = (req.body ?? {}) as { role?: string };
    if (role && !['learner', 'trainer', 'admin'].includes(role)) return reply.code(400).send({ error: 'Invalid role' });
    if (id === req.user!.id && role && role !== 'admin') return reply.code(400).send({ error: 'You cannot remove your own admin role' });
    if (role) db.run('UPDATE users SET role = ? WHERE id = ?', role, id);
    return { ok: true };
  });

  /** An administrator sends a reset link to a user, and gets the link too (to pass it on if the email does not arrive). */
  app.post('/api/admin/users/:id/password-reset', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const user = db.get('SELECT id, name, email, locale FROM users WHERE id = ?', id);
    if (!user) return reply.code(404).send({ error: 'User not found' });
    const token = createResetToken(db, user.id, req.user!.id);
    const link = resetLink(token);
    enqueueEmail(db, user.email, 'password_reset', toLocale(user.locale), { name: user.name, link, minutes: RESET_MINUTES });
    audit(db, { id: req.user!.id, email: req.user!.email }, 'password.reset_sent', { id: user.id, email: user.email });
    return { ok: true, link, minutes: RESET_MINUTES, emailed: smtpConfigured() };
  });

  // ── Learner environments (requirement E8 + supervision D13) ─────────────
  /** A trainer opens a learner's VS Code. The access is recorded in the learner's own activity feed. */
  app.post('/api/admin/users/:id/workspace', { preHandler: requireStaff }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const learner = db.get('SELECT id, name FROM users WHERE id = ?', id);
    if (!learner) return reply.code(404).send({ error: 'User not found' });
    const ws = workspaceIdFor(db, id);
    try {
      const r = await workspace.ensure(ws, profileFor(db, id));
      if (!r.ide) return reply.code(501).send({ error: 'VS Code is not available with the current workspace driver' });
    } catch (e) {
      return reply.code(e instanceof WorkspaceUnavailable ? 503 : 500).send({ error: (e as Error).message });
    }
    logActivity(db, id, 'trainer_access', req.user!.email, `${req.user!.name} (${req.user!.role}) opened your workspace`);
    const token = signWorkspaceToken({ uid: req.user!.id, ws }, 2 * 3600);
    return { url: `${config.idePublicUrl}/${ws}/__open?token=${encodeURIComponent(token)}&folder=`, learner: learner.name };
  });

  app.get('/api/admin/workspaces', { preHandler: requireStaff }, async (_req, reply) => {
    let data;
    try { data = await workspace.list(); } catch (e) { return reply.code(503).send({ error: (e as Error).message }); }
    const owners = new Map(db.all('SELECT w.id, u.id uid, u.name, u.email FROM workspaces w JOIN users u ON u.id = w.user_id').map((r) => [r.id, r]));
    const rank = (w: any) => (w.state === 'running' ? 0 : 2) + (w.user ? 0 : 1);
    const workspaces = data.workspaces.map((w) => ({ ...w, user: owners.get(w.ws) ?? null }))
      .sort((a, b) => rank(a) - rank(b) || String(b.last_active_at ?? '').localeCompare(String(a.last_active_at ?? '')));
    return { ...data, workspaces };
  });

  app.post('/api/admin/workspaces/:ws/:action', { preHandler: requireStaff }, async (req, reply) => {
    const { ws, action } = req.params as { ws: string; action: string };
    const owner = db.get('SELECT user_id FROM workspaces WHERE id = ?', ws);
    if (!owner) return reply.code(404).send({ error: 'Workspace not found' });
    const profile = profileFor(db, owner.user_id);
    try {
      if (action === 'stop') await workspace.stop(ws);
      else if (action === 'restart') await workspace.restart(ws, profile);
      else if (action === 'reset-settings') await workspace.resetSettings(ws, profile);
      else return reply.code(400).send({ error: 'Unknown action' });
    } catch (e) { return reply.code(503).send({ error: (e as Error).message }); }
    if (action !== 'stop') logActivity(db, owner.user_id, 'trainer_access', req.user!.email, `${req.user!.name} ran "${action}" on your workspace`);
    return { ok: true };
  });

  app.get('/api/admin/:entity', { preHandler: requireAdmin }, async (req, reply) => {
    const e = entity((req.params as any).entity);
    if (!e) return reply.code(404).send({ error: 'Unknown entity' });
    const filter = (req.query as any)?.filter as string | undefined;
    const rows = e.filter && filter ? db.all(`SELECT * FROM ${e.table} WHERE ${e.filter} = ? ORDER BY ${e.order}`, filter) : db.all(`SELECT * FROM ${e.table} ORDER BY ${e.order}`);
    return { items: rows.map((r) => hydrate(e, r)) };
  });

  app.get('/api/admin/:entity/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const { entity: name, id } = req.params as { entity: string; id: string };
    const e = entity(name);
    const row = e && db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id);
    if (!e || !row) return reply.code(404).send({ error: 'Not found' });
    return { item: hydrate(e, row) };
  });

  app.post('/api/admin/:entity', { preHandler: requireAdmin }, async (req, reply) => {
    const e = entity((req.params as any).entity);
    if (!e) return reply.code(404).send({ error: 'Unknown entity' });
    const body = (req.body ?? {}) as any;
    if (!IDENT.test(String(body.id ?? ''))) return reply.code(400).send({ error: 'id must be a slug (letters, digits, . _ -)' });
    if (db.get(`SELECT id FROM ${e.table} WHERE id = ?`, body.id)) return reply.code(409).send({ error: 'id already exists' });
    try { db.tx(() => write(e, body.id, body, true)); } catch (err) { return reply.code(400).send({ error: (err as Error).message }); }
    return { item: hydrate(e, db.get(`SELECT * FROM ${e.table} WHERE id = ?`, body.id)) };
  });

  app.put('/api/admin/:entity/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const { entity: name, id } = req.params as { entity: string; id: string };
    const e = entity(name);
    const row = e && db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id);
    if (!e || !row) return reply.code(404).send({ error: 'Not found' });
    try {
      db.tx(() => {
        const before = hydrate(e, row);
        db.run('INSERT INTO content_versions (entity, entity_id, version, snapshot, author_id) VALUES (?,?,?,?,?)', name, id, row.version ?? 0, json.str(before), req.user!.id);
        write(e, id, req.body ?? {}, false);
      });
    } catch (err) { return reply.code(400).send({ error: (err as Error).message }); }
    return { item: hydrate(e, db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id)) };
  });

  app.delete('/api/admin/:entity/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const { entity: name, id } = req.params as { entity: string; id: string };
    const e = entity(name);
    const row = e && db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id);
    if (!e || !row) return reply.code(404).send({ error: 'Not found' });
    db.tx(() => {
      db.run('INSERT INTO content_versions (entity, entity_id, version, snapshot, author_id) VALUES (?,?,?,?,?)', name, id, row.version ?? 0, json.str({ ...hydrate(e, row), _deleted: true }), req.user!.id);
      db.run(`DELETE FROM ${e.table} WHERE id = ?`, id);
    });
    return { ok: true };
  });

  app.get('/api/admin/:entity/:id/versions', { preHandler: requireAdmin }, async (req) => {
    const { entity: name, id } = req.params as { entity: string; id: string };
    return {
      versions: db.all('SELECT v.id, v.version, v.created_at, u.name author, v.snapshot FROM content_versions v LEFT JOIN users u ON u.id = v.author_id WHERE entity = ? AND entity_id = ? ORDER BY v.id DESC', name, id)
        .map((v) => ({ ...v, snapshot: json.parse(v.snapshot, {}) })),
    };
  });

  app.post('/api/admin/:entity/:id/versions/:vid/restore', { preHandler: requireAdmin }, async (req, reply) => {
    const { entity: name, id, vid } = req.params as { entity: string; id: string; vid: string };
    const e = entity(name);
    const v = db.get('SELECT * FROM content_versions WHERE id = ? AND entity = ? AND entity_id = ?', Number(vid), name, id);
    if (!e || !v) return reply.code(404).send({ error: 'Version not found' });
    const snap = json.parse<any>(v.snapshot, {});
    delete snap._deleted;
    const row = db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id);
    db.tx(() => {
      if (row) {
        db.run('INSERT INTO content_versions (entity, entity_id, version, snapshot, author_id) VALUES (?,?,?,?,?)', name, id, row.version ?? 0, json.str(hydrate(e, row)), req.user!.id);
        write(e, id, snap, false);
      } else {
        write(e, id, snap, true);
      }
    });
    return { item: hydrate(e, db.get(`SELECT * FROM ${e.table} WHERE id = ?`, id)) };
  });
}
