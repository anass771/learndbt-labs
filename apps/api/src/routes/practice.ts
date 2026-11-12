import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { requireUser } from '../auth.js';
import { logActivity } from '../services/analytics.js';
import { cheatsheets, DECKS, type Deck, flashcardSession, glossary, playground, reviewCard, traps } from '../services/practice.js';
import { profileFor, workspace, workspaceIdFor, WorkspaceUnavailable } from '../services/workspaceClient.js';

/** Practice and reference pages: exam traps, flashcards, glossary, cheat sheets and the selection playground. */
export function practiceRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/traps', { preHandler: requireUser }, async () => traps());
  app.get('/api/glossary', { preHandler: requireUser }, async () => ({ terms: glossary() }));
  app.get('/api/cheatsheets', { preHandler: requireUser }, async () => ({ sheets: cheatsheets() }));

  // ── Flashcards (spaced repetition) ─────────────────────────────
  const decksOf = (raw: unknown): Deck[] => {
    const d = String(raw ?? 'traps,missed').split(',').filter((x): x is Deck => (DECKS as string[]).includes(x));
    return d.length ? d : ['traps', 'missed'];
  };
  app.get('/api/flashcards', { preHandler: requireUser }, async (req) => flashcardSession(db, req.user!.id, decksOf((req.query as any)?.decks)));
  app.post('/api/flashcards/review', { preHandler: requireUser }, async (req, reply) => {
    const { card_id, knew } = (req.body as any) ?? {};
    if (typeof card_id !== 'string' || !/^(trap|term|q):[\w.:-]{1,120}$/.test(card_id) || typeof knew !== 'boolean') return reply.code(400).send({ error: 'Invalid review' });
    return reviewCard(db, req.user!.id, card_id, knew);
  });

  // ── Selection playground (real dbt ls in the learner's workspace) ─
  const pg = () => playground();
  const setupOf = (tag: string) => {
    const p = pg().projects.find((x) => x.tag === tag);
    return p ? { tag: p.tag, state: p.state } : null;
  };
  const publicChallenge = (c: any, row: any) => ({
    id: c.id, project: c.project, title: c.title, prompt: c.prompt, start: c.start ?? null, fixed: c.fixed ?? null,
    hints: c.hints, require: c.require?.message ?? null,
    solved: !!row?.solved_at, attempts: row?.attempts ?? 0, selection: row?.selection ?? null,
    ...(row?.solved_at ? { answer: c.answer, explain: c.explain } : {}),
  });
  app.get('/api/playground', { preHandler: requireUser }, async (req) => {
    const rows = new Map(db.all('SELECT * FROM playground_progress WHERE user_id = ?', req.user!.id).map((r) => [r.challenge_id, r]));
    const { projects, challenges } = pg();
    return { projects: projects.map((p) => ({ tag: p.tag, title: p.title, lesson: p.lesson ?? null, state_dir: p.state?.dir ?? null })), challenges: challenges.map((c) => publicChallenge(c, rows.get(c.id))) };
  });

  const ws = async (uid: number) => { const id = workspaceIdFor(db, uid); await workspace.ensure(id, profileFor(db, uid)); return id; };
  const fail = (reply: any, e: unknown) => reply.code(e instanceof WorkspaceUnavailable ? 503 : /^(This|The|“|Invalid)/.test((e as Error).message) ? 400 : 500).send({ error: (e as Error).message });

  app.get('/api/playground/:tag/graph', { preHandler: requireUser }, async (req, reply) => {
    const setup = setupOf((req.params as any).tag);
    if (!setup) return reply.code(404).send({ error: 'Unknown project' });
    try { return await workspace.playgroundGraph(await ws(req.user!.id), setup); } catch (e) { return fail(reply, e); }
  });
  app.post('/api/playground/:tag/ls', { preHandler: requireUser }, async (req, reply) => {
    const setup = setupOf((req.params as any).tag);
    if (!setup) return reply.code(404).send({ error: 'Unknown project' });
    const selection = String((req.body as any)?.selection ?? '').slice(0, 400);
    try { return await workspace.playgroundLs(await ws(req.user!.id), setup, selection); } catch (e) { return fail(reply, e); }
  });

  // A challenge is solved when the selection gives exactly the nodes of the reference answer (any expression works).
  const answers = new Map<string, string[]>();
  app.post('/api/playground/challenges/:id/check', { preHandler: requireUser }, async (req, reply) => {
    const c = pg().challenges.find((x) => x.id === (req.params as any).id);
    if (!c) return reply.code(404).send({ error: 'Unknown challenge' });
    const setup = setupOf(c.project)!;
    const uid = req.user!.id;
    const selection = String((req.body as any)?.selection ?? '').trim().slice(0, 400);
    if (!selection) return reply.code(400).send({ error: 'Type a selection first.' });
    const withFixed = (s: string) => `${s}${c.fixed ? ` ${c.fixed}` : ''}`;
    try {
      const id = await ws(uid);
      if (!answers.has(c.id)) answers.set(c.id, (await workspace.playgroundLs(id, setup, withFixed(c.answer))).ids);
      const want = answers.get(c.id)!;
      const got = await workspace.playgroundLs(id, setup, withFixed(selection));
      const g = new Set(got.ids); const w = new Set(want);
      const missing = want.filter((x) => !g.has(x));
      const extra = got.ids.filter((x) => !w.has(x));
      let ok = !got.error && !missing.length && !extra.length;
      let message: string;
      if (got.error) message = 'dbt stops with an error. Read it, then fix your selection.';
      else if (missing.length || extra.length) {
        const parts = [];
        if (missing.length) parts.push(`${missing.length} node${missing.length === 1 ? ' is' : 's are'} missing`);
        if (extra.length) parts.push(`${extra.length} node${extra.length === 1 ? ' is' : 's are'} too many`);
        message = `Not yet: ${parts.join(', ')}.`;
      } else if (c.require && !new RegExp(c.require.pattern).test(selection)) { ok = false; message = `Right nodes, but: ${c.require.message}`; }
      else message = 'Correct: your selection gives exactly the expected nodes.';
      const before = db.get('SELECT solved_at FROM playground_progress WHERE user_id = ? AND challenge_id = ?', uid, c.id);
      db.run(`INSERT INTO playground_progress (user_id, challenge_id, selection, attempts, solved_at) VALUES (?,?,?,1,${ok ? "datetime('now')" : 'NULL'})
              ON CONFLICT (user_id, challenge_id) DO UPDATE SET selection = excluded.selection, attempts = attempts + 1,
              solved_at = coalesce(solved_at, excluded.solved_at)`, uid, c.id, selection);
      if (ok && !before?.solved_at) logActivity(db, uid, 'playground_solved', c.id, `Solved the selection challenge: ${c.title}`);
      return { ok, message, missing, extra, result: got, ...(ok ? { answer: c.answer, explain: c.explain } : {}) };
    } catch (e) { return fail(reply, e); }
  });
}
