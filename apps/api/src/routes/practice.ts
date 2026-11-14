import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import { logActivity } from '../services/analytics.js';
import { compareResult, sqlPractice } from '../services/sql.js';
import type { Db } from '../db.js';
import { requireUser } from '../auth.js';
import { cheatsheets, DECKS, type Deck, flashcardSession, glossary, reviewCard, traps } from '../services/practice.js';

/** Practice and reference pages: exam traps, flashcards, glossary, cheat sheets and SQL practice. */
export function practiceRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/traps', { preHandler: requireUser }, async () => traps());
  app.get('/api/glossary', { preHandler: requireUser }, async () => ({ terms: glossary() }));
  app.get('/api/cheatsheets', { preHandler: requireUser }, async () => ({ sheets: cheatsheets() }));

  // ── Flashcards (spaced repetition) ─────────────────────────────
  const decksOf = (raw: unknown): Deck[] => {
    const d = String(raw ?? 'traps,missed').split(',').filter((x): x is Deck => (DECKS as string[]).includes(x));
    return d.length ? d : ['traps', 'missed'];
  };
  app.get('/api/flashcards', { preHandler: requireUser }, async (req) => flashcardSession(db, req.user!.id, decksOf((req.query as any)?.decks), req.lang));
  app.post('/api/flashcards/review', { preHandler: requireUser }, async (req, reply) => {
    const { card_id, knew } = (req.body as any) ?? {};
    if (typeof card_id !== 'string' || !/^(trap|term|q):[\w.:-]{1,120}$/.test(card_id) || typeof knew !== 'boolean') return reply.code(400).send({ error: 'Invalid review' });
    return reviewCard(db, req.user!.id, card_id, knew);
  });

  // ── SQL practice (Chapter 4, DuckDB-WASM in the browser) ─────────
  // The practice database of the book: setup.sql and its CSV files, loaded by the browser.
  const PRACTICE_FILES = /^(setup\.sql|bootcamp\.sql|data\/[a-z_]+\.csv)$/;
  app.get('/api/practice-db/*', { preHandler: requireUser }, async (req, reply) => {
    const rel = String((req.params as any)['*'] ?? '');
    if (!PRACTICE_FILES.test(rel)) return reply.code(404).send({ error: 'Not found' });
    const file = path.join(config.contentDir, 'templates', 'practice', rel);
    if (!fs.existsSync(file)) return reply.code(404).send({ error: 'Not found' });
    return reply.header('cache-control', 'private, max-age=3600').type(rel.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'text/plain; charset=utf-8').send(fs.readFileSync(file, 'utf8'));
  });

  const publicExercise = (e: any, row: any) => ({
    id: e.id, group: e.group, title: e.title, prompt: e.prompt, hint: e.hint ?? null, hints: e.hints ?? (e.hint ? [e.hint] : []), difficulty: e.difficulty ?? null, starter: e.starter ?? null,
    check: e.check ?? null, ordered: !!e.ordered, names: !!e.names, require: e.require?.message ?? null, forbid: e.forbid?.message ?? null,
    expected_columns: e.names ? e.expected.columns : null,
    solved: !!row?.solved_at, attempts: row?.attempts ?? 0, code: row?.code ?? null,
    ...(row?.solved_at || row?.revealed ? { solution: e.solution, explain: e.explain ?? null } : {}),
  });
  app.get('/api/sql', { preHandler: requireUser }, async (req) => {
    const rows = new Map(db.all('SELECT * FROM sql_progress WHERE user_id = ?', req.user!.id).map((r) => [r.exercise_id, r]));
    const all = sqlPractice();
    // `?lesson=` returns only the practice lab of that lesson (what a lesson page needs).
    const lesson = (req.query as any)?.lesson;
    const groups = lesson ? all.groups.filter((g) => g.lesson === String(lesson)) : all.groups;
    const ids = new Set(groups.map((g) => g.id));
    return { groups, exercises: all.exercises.filter((e) => ids.has(e.group)).map((e) => publicExercise(e, rows.get(e.id))) };
  });

  const progress = (uid: number, id: string, code: string, solved: boolean) => db.run(
    `INSERT INTO sql_progress (user_id, exercise_id, code, attempts, solved_at) VALUES (?,?,?,1,${solved ? "datetime('now')" : 'NULL'})
     ON CONFLICT (user_id, exercise_id) DO UPDATE SET code = excluded.code, attempts = attempts + 1, solved_at = coalesce(solved_at, excluded.solved_at)`,
    uid, id, code);
  app.post('/api/sql/:id/check', { preHandler: requireUser }, async (req, reply) => {
    const ex = sqlPractice().exercises.find((e) => e.id === (req.params as any).id);
    if (!ex) return reply.code(404).send({ error: 'Unknown exercise' });
    const body = (req.body as any) ?? {};
    const code = String(body.code ?? '').slice(0, 20_000);
    const columns = Array.isArray(body.columns) ? body.columns.slice(0, 200).map(String) : null;
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 5000).filter(Array.isArray) : null;
    if (!code.trim() || !columns || !rows) return reply.code(400).send({ error: 'Run your SQL first.' });
    const uid = req.user!.id;
    const before = db.get('SELECT solved_at FROM sql_progress WHERE user_id = ? AND exercise_id = ?', uid, ex.id);
    const r = compareResult(ex, code, { columns, rows }, req.lang);
    progress(uid, ex.id, code, r.ok);
    if (r.ok && !before?.solved_at) logActivity(db, uid, 'sql_solved', ex.id, `Solved the SQL exercise: ${ex.title}`);
    return { ...r, ...(r.ok ? { solution: ex.solution, explain: ex.explain ?? null } : {}) };
  });
  // The solution is shown on request after two attempts (the learner keeps the exercise unsolved).
  app.post('/api/sql/:id/solution', { preHandler: requireUser }, async (req, reply) => {
    const ex = sqlPractice().exercises.find((e) => e.id === (req.params as any).id);
    if (!ex) return reply.code(404).send({ error: 'Unknown exercise' });
    const row = db.get('SELECT attempts, solved_at FROM sql_progress WHERE user_id = ? AND exercise_id = ?', req.user!.id, ex.id);
    if (!row?.solved_at && (row?.attempts ?? 0) < 2) return reply.code(403).send({ error: 'Try at least twice before you look at the solution.' });
    db.run('UPDATE sql_progress SET revealed = 1 WHERE user_id = ? AND exercise_id = ?', req.user!.id, ex.id);
    return { solution: ex.solution, explain: ex.explain ?? null };
  });
}
