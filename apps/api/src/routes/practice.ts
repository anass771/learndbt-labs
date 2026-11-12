import type { FastifyInstance } from 'fastify';
import type { Db } from '../db.js';
import { requireUser } from '../auth.js';
import { cheatsheets, DECKS, type Deck, flashcardSession, glossary, reviewCard, traps } from '../services/practice.js';

/** Practice and reference pages: exam traps, flashcards, glossary and cheat sheets. */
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
}
