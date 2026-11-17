/** Congratulations: returned once per milestone, biggest milestone first. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { celebrate } from '../src/services/celebrations.js';

config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

describe('celebrations', async () => {
  const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'demo@learndbt.dev', password: 'demo1234' } });
  const cookie = String(login.headers['set-cookie']).split(';')[0];
  const call = async (method: string, url: string, payload: unknown = {}) =>
    (await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, 'content-type': 'application/json' } })).json() as any;
  const uid = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'").id as number;
  await call('POST', '/api/me/session', { plan_id: 'certification' });
  const session = db.get('SELECT module_ids FROM learning_sessions WHERE user_id = ?', uid);
  const planModules: string[] = JSON.parse(session.module_ids);
  const part = (m: string) => db.get('SELECT phase FROM modules WHERE id = ?', m).phase;
  // A module that has a lab and a quiz, in a book part with other modules (so the part is not completed with it).
  const moduleId = planModules.find((m) => db.get('SELECT 1 x FROM labs WHERE module_id = ?', m) && db.get('SELECT 1 x FROM quizzes WHERE module_id = ?', m)
    && planModules.filter((x) => part(x) === part(m)).length > 1)!;
  const lessons = db.all('SELECT id FROM lessons WHERE module_id = ? ORDER BY ord', moduleId).map((l) => l.id as string);
  const labs = db.all('SELECT id FROM labs WHERE module_id = ?', moduleId).map((l) => l.id as string);
  const quiz = db.get('SELECT id, pass_score FROM quizzes WHERE module_id = ?', moduleId);

  it('celebrates a finished lesson once', async () => {
    const r = await call('POST', `/api/lessons/${lessons[0]}/complete`);
    assert.equal(r.celebrations.length, 1);
    assert.equal(r.celebrations[0].kind, 'lesson');
    assert.equal(r.celebrations[0].level, 1);
    assert.equal(r.celebrations[0].stats.done, 1);
    assert.deepEqual((await call('POST', `/api/lessons/${lessons[0]}/complete`)).celebrations, []);
  });

  it('celebrates a finished lab with its statistics', () => {
    for (const lab of labs) db.run("INSERT INTO lab_sessions (user_id, lab_id, status, attempts, completed_at) VALUES (?, ?, 'completed', 3, datetime('now'))", uid, lab);
    const c = celebrate(db, uid, { type: 'lab', id: labs[0] });
    assert.equal(c[0].kind, 'lab');
    assert.equal(typeof c[0].stats.steps, 'number');
    assert.equal(c[0].stats.hints, 0);
    assert.deepEqual(celebrate(db, uid, { type: 'lab', id: labs[0] }), []);
  });

  it('celebrates the module as soon as it is validated: quiz passed and labs passed (reading is not required)', async () => {
    const r = db.run('INSERT INTO quiz_attempts (user_id, quiz_id, module_id, total, correct, score_pct, passed, duration_s) VALUES (?,?,?,?,?,?,?,?)', uid, quiz.id, moduleId, 10, 9, 90, 1, 60);
    const q = celebrate(db, uid, { type: 'quiz', attemptId: Number(r.lastInsertRowid) });
    assert.deepEqual(q.map((c) => c.kind), ['quiz', 'module']);
    assert.equal(q[0].stats.first_try, true);
    // The remaining lessons do not celebrate the module a second time.
    for (const l of lessons.slice(1, -1)) await call('POST', `/api/lessons/${l}/complete`);
    const last = await call('POST', `/api/lessons/${lessons.at(-1)}/complete`);
    assert.ok(!last.celebrations.some((c: any) => c.kind === 'module'));
  });

  it('does not celebrate a failed quiz', () => {
    const r = db.run('INSERT INTO quiz_attempts (user_id, quiz_id, module_id, total, correct, score_pct, passed, duration_s) VALUES (?,?,?,?,?,?,?,?)', uid, quiz.id, moduleId, 10, 2, 20, 0, 60);
    assert.deepEqual(celebrate(db, uid, { type: 'quiz', attemptId: Number(r.lastInsertRowid) }), []);
  });
});
