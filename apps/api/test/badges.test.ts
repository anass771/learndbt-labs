/** Badges (catalogue, metrics, awarding) and feedback on the whole training. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { BADGES, badgeMetrics, evaluateAchievements } from '../src/services/achievements.js';
import { exportUserData } from '../src/services/privacy.js';

config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

async function session(email: string, password: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  return async (method: string, url: string, payload?: unknown) => {
    const res = await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}) } });
    return { status: res.statusCode, body: res.json() as any };
  };
}

describe('badges and feedback', async () => {
  const demo = await session('demo@learndbt.dev', 'demo1234');
  const admin = await session('admin@learndbt.dev', 'admin1234');
  const uid = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'").id as number;
  await demo('POST', '/api/me/session', { plan_id: 'certification' });
  const lessonId = db.get('SELECT id FROM lessons ORDER BY id LIMIT 1').id;

  it('synchronises the badge catalogue into the database', () => {
    assert.equal(Number(db.get('SELECT count(*) n FROM achievements').n), BADGES.length);
    assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
    for (const b of BADGES) assert.ok(b.title.fr && b.title.en && b.description.fr && b.description.en, b.id);
  });

  it('awards a badge with its title, and lists progress for the others', async () => {
    const r = await demo('POST', `/api/lessons/${lessonId}/complete`);
    const first = r.body.achievements.find((a: any) => a.id === 'first-lesson');
    assert.equal(first.title.fr, 'Premier pas');
    const list = (await demo('GET', '/api/me/badges')).body.badges;
    assert.ok(list.find((b: any) => b.id === 'first-lesson').earned_at);
    const labs = list.find((b: any) => b.id === 'five-labs');
    assert.deepEqual([labs.earned_at, labs.value, labs.min], [null, 0, 5]);
  });

  it('computes streaks, weekends and comebacks from learning days', () => {
    const add = (d: string) => db.run("INSERT INTO activity (user_id, kind, ref, label, seconds, created_at) VALUES (?, 'heartbeat', 'x', 'x', 600, ?)", uid, `${d} 10:00:00`);
    ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-25', '2026-06-27', '2026-06-28'].forEach(add);
    const m = badgeMetrics(db, uid);
    assert.ok(m.streak >= 4);
    assert.equal(m.weekend, 1); // Saturday 27 + Sunday 28 June 2026
    assert.equal(m.comeback, 1); // 21 days without learning
    const got = evaluateAchievements(db, uid).map((b) => b.id);
    assert.ok(got.includes('streak-3') && got.includes('weekend') && got.includes('comeback') && got.includes('streak-7'));
    assert.ok(!got.includes('on-fire'));
    assert.deepEqual(evaluateAchievements(db, uid), []); // awarded once
  });

  it('opens feedback only near the end of the plan', async () => {
    const before = await demo('GET', '/api/me/feedback');
    assert.equal(before.body.eligible, false);
    assert.equal((await demo('PUT', '/api/me/feedback', { rating: 5, comment: 'Great' })).status, 403);

    // Finish every lesson, lab and quiz of the plan.
    const ids = JSON.parse(db.get('SELECT module_ids FROM learning_sessions WHERE user_id = ?', uid).module_ids) as string[];
    const ph = ids.map(() => '?').join(',');
    for (const l of db.all(`SELECT id FROM lessons WHERE module_id IN (${ph})`, ...ids)) db.run("INSERT OR REPLACE INTO user_progress (user_id, item_type, item_id, status, completed_at) VALUES (?, 'lesson', ?, 'completed', datetime('now'))", uid, l.id);
    for (const l of db.all(`SELECT id FROM labs WHERE module_id IN (${ph})`, ...ids)) db.run("INSERT OR REPLACE INTO lab_sessions (user_id, lab_id, status, attempts, completed_at) VALUES (?, ?, 'completed', 99, datetime('now'))", uid, l.id);
    for (const q of db.all(`SELECT id, module_id FROM quizzes WHERE module_id IN (${ph})`, ...ids)) db.run('INSERT INTO quiz_attempts (user_id, quiz_id, module_id, total, correct, score_pct, passed, duration_s) VALUES (?,?,?,?,?,?,?,?)', uid, q.id, q.module_id, 10, 9, 90, 1, 60);
    assert.equal((await demo('GET', '/api/me/feedback')).body.eligible, true);

    assert.equal((await demo('PUT', '/api/me/feedback', { rating: 0 })).status, 400);
    assert.equal((await demo('PUT', '/api/me/feedback', { rating: 4, comment: 'x'.repeat(3001) })).status, 400);
    const r = await demo('PUT', '/api/me/feedback', { rating: 4, comment: 'Les labs sont top, un peu plus de vidéos ?' });
    assert.equal(r.status, 200);
    assert.equal(r.body.feedback.rating, 4);
    const ids2 = r.body.achievements.map((a: any) => a.id);
    assert.ok(ids2.includes('voice') && ids2.includes('graduate') && ids2.includes('phase-2') && ids2.includes('fifteen-labs'));
    assert.equal(r.body.achievements[0].tier, 'gold'); // most prestigious first
    // Editing keeps one feedback per learning session
    await demo('PUT', '/api/me/feedback', { rating: 5, comment: 'Finalement 5 étoiles' });
    assert.equal(Number(db.get('SELECT count(*) n FROM training_feedback WHERE user_id = ?', uid).n), 1);
  });

  it('shows feedback to the staff and in the GDPR export', async () => {
    assert.equal((await demo('GET', '/api/admin/feedback')).status, 403);
    const r = await admin('GET', '/api/admin/feedback');
    assert.deepEqual(r.body.summary, { count: 1, average: 5, distribution: [0, 0, 0, 0, 1] });
    assert.equal(r.body.feedback[0].comment, 'Finalement 5 étoiles');
    assert.equal((await admin('GET', '/api/admin/overview')).body.feedback.average, 5);
    assert.equal((await admin('GET', `/api/admin/learners/${uid}`)).body.feedback.rating, 5);
    assert.equal(exportUserData(db, uid)!.training_feedback.length, 1);
  });
});
