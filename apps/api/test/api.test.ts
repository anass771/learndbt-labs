import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { loadContent, shuffleOptions, validateContent } from '../src/content.js';
import { config } from '../src/config.js';

// Unit tests never reach a real Workspace Service (port 9 = discard, nothing listens).
config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

async function login(email: string, password: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  assert.equal(r.statusCode, 200, r.body);
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  return (method: string, url: string, payload?: unknown) =>
    app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, ...(payload !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : {}) } });
}

describe('content', () => {
  it('is referentially valid', () => {
    assert.deepEqual(validateContent(loadContent(config.contentDir)), []);
  });
  it('shuffles options deterministically and keeps answers consistent', () => {
    const q = { id: 'x1', type: 'single', prompt: '', options: ['a', 'b', 'c', 'd'], answer: [1] };
    const s1 = shuffleOptions(q); const s2 = shuffleOptions(q);
    assert.deepEqual(s1, s2);
    assert.equal(s1.options[s1.answer[0]], 'b');
    assert.deepEqual(shuffleOptions({ ...q, type: 'true_false', options: ['True', 'False'] }).options, ['True', 'False']);
  });
});

describe('auth', () => {
  it('registers, rejects duplicates and weak input', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'new@x.io', name: 'New', password: 'longenough', consent: true } });
    assert.equal(r.statusCode, 200);
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'NEW@x.io', name: 'New', password: 'longenough', consent: true } });
    assert.equal(r.statusCode, 409);
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'bad', name: 'N', password: 'x' } });
    assert.equal(r.statusCode, 400);
  });
  it('rejects wrong passwords and anonymous access', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'demo@learndbt.dev', password: 'nope' } });
    assert.equal(r.statusCode, 401);
    assert.equal((await app.inject({ method: 'GET', url: '/api/me/dashboard' })).statusCode, 401);
  });
  it('requires JSON for mutations (CSRF guard)', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/logout', payload: 'x=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    assert.equal(r.statusCode, 415);
  });
});

describe('learning journey', () => {
  let as: Awaited<ReturnType<typeof login>>;
  before(async () => { as = await login('demo@learndbt.dev', 'demo1234'); });

  it('requires a learning session before the dashboard', async () => {
    const r = await as('GET', '/api/me/dashboard');
    assert.equal(r.statusCode, 409);
  });

  it('creates a session from a plan and a custom plan', async () => {
    let r = await as('POST', '/api/me/session', { plan_id: 'custom', module_ids: [] });
    assert.equal(r.statusCode, 400);
    r = await as('POST', '/api/me/session', { plan_id: 'custom', module_ids: ['m16-testing', 'm07-models-sources-dag'] });
    assert.deepEqual(r.json().session.module_ids, ['m07-models-sources-dag', 'm16-testing']);
    r = await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', level: 'intermediate', known_skills: ['sql'], target_date: '2027-03-01' });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().session.module_ids.length, 22);
  });

  it('builds the dashboard, plan and next step', async () => {
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.progress.modules_total, 22);
    assert.equal(d.next_step.type, 'lesson');
    assert.equal(d.next_step.id, 'm01-l1');
    const p = (await as('GET', '/api/me/plan')).json();
    assert.equal(p.phases.length, 4);
    assert.equal(p.phases[0].modules[2].status, 'locked', 'Git requires Unix first');
  });

  it('completes lessons and moves the next step', async () => {
    for (const l of ['m01-l1', 'm01-l2']) assert.equal((await as('POST', `/api/lessons/${l}/complete`)).statusCode, 200);
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.next_step.type, 'quiz');
    assert.ok(d.achievements.find((a: any) => a.id === 'first-lesson').earned_at);
  });

  it('grades a quiz, fills and resolves the Error Notebook', async () => {
    const quiz = (await as('GET', '/api/quizzes/m01-quiz')).json();
    assert.ok(quiz.questions.every((q: any) => !('answer' in q)), 'answers must not leak');
    const all = db.all("SELECT id, answer FROM questions WHERE quiz_id = 'm01-quiz'");
    const right = Object.fromEntries(all.map((q) => [q.id, JSON.parse(q.answer)]));
    const wrongOnFirst = { ...right, [all[0].id]: [(right[all[0].id][0] + 1) % 2] };
    let r = await as('POST', '/api/quizzes/m01-quiz/attempts', { responses: wrongOnFirst, duration_s: 42 });
    assert.equal(r.json().score_pct, 75);
    assert.equal(r.json().passed, true);
    const res = (await as('GET', `/api/quiz-attempts/${r.json().attempt_id}`)).json();
    assert.equal(res.attempt.correct, 3);
    assert.equal(res.questions.filter((q: any) => !q.correct).length, 1);
    let errors = (await as('GET', '/api/me/errors')).json();
    assert.equal(errors.entries.filter((e: any) => !e.resolved_at).length, 1);
    // Retry correctly from the notebook → resolved
    r = await as('POST', `/api/me/errors/${errors.entries[0].id}/retry`, { given: right[all[0].id] });
    assert.equal(r.json().correct, true);
    errors = (await as('GET', '/api/me/errors')).json();
    assert.equal(errors.entries.filter((e: any) => !e.resolved_at).length, 0);
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.progress.modules_completed, 1, 'm01 has 2 lessons + a passed quiz and no lab');
    assert.ok(d.skills.find((s: any) => s.id === 'data-foundations').mastery !== null);
  });

  it('runs a mock exam with domain analysis', async () => {
    let r = await as('POST', '/api/mock-exams/mock-quick/attempts', { mode: 'practice' });
    const id = r.json().attempt_id;
    const a = (await as('GET', `/api/mock-attempts/${id}`)).json();
    assert.equal(a.questions.length, 15);
    assert.equal(new Set(a.questions.map((q: any) => q.id)).size, 15, 'no duplicate question');
    const first = a.questions[0];
    r = await as('POST', `/api/mock-attempts/${id}/check`, { question_id: first.id, given: [0] });
    assert.ok('correct' in r.json());
    const answers = Object.fromEntries(db.all(`SELECT id, answer FROM questions WHERE id IN (${a.questions.map(() => '?').join(',')})`, ...a.questions.map((q: any) => q.id)).map((q) => [q.id, JSON.parse(q.answer)]));
    assert.equal((await as('PUT', `/api/mock-attempts/${id}/responses`, { responses: answers, flagged: [first.id] })).statusCode, 200);
    r = await as('POST', `/api/mock-attempts/${id}/submit`, {});
    assert.equal(r.statusCode, 200);
    const res = (await as('GET', `/api/mock-attempts/${id}`)).json();
    assert.equal(res.attempt.score_pct, 100);
    assert.ok(res.domains.some((d: any) => d.total > 0));
    const cert = (await as('GET', '/api/certification')).json();
    assert.ok(cert.score > 0);
    assert.equal(cert.domains.length, 8);
    assert.equal(cert.mocks.length, 1);
  });

  it('isolates users from each other', async () => {
    const other = await login('admin@learndbt.dev', 'admin1234');
    const mine = db.get('SELECT id FROM mock_attempts ORDER BY id DESC LIMIT 1')!.id;
    assert.equal((await other('GET', `/api/mock-attempts/${mine}`)).statusCode, 404);
    const q = db.get('SELECT id FROM quiz_attempts ORDER BY id DESC LIMIT 1')!.id;
    assert.equal((await other('GET', `/api/quiz-attempts/${q}`)).statusCode, 404);
  });
});

describe('admin', () => {
  it('is forbidden to learners', async () => {
    const as = await login('demo@learndbt.dev', 'demo1234');
    assert.equal((await as('GET', '/api/admin/modules')).statusCode, 403);
  });
  it('edits content with versioning and restores a version', async () => {
    const as = await login('admin@learndbt.dev', 'admin1234');
    const before = (await as('GET', '/api/admin/lessons/m01-l1')).json().item;
    let r = await as('PUT', '/api/admin/lessons/m01-l1', { title: 'Edited title' });
    assert.equal(r.json().item.title, 'Edited title');
    assert.equal(r.json().item.version, before.version + 1);
    const versions = (await as('GET', '/api/admin/lessons/m01-l1/versions')).json().versions;
    assert.equal(versions[0].snapshot.title, before.title);
    r = await as('POST', `/api/admin/lessons/m01-l1/versions/${versions[0].id}/restore`);
    assert.equal(r.json().item.title, before.title);
    // Relations: module skills
    r = await as('PUT', '/api/admin/modules/m02-unix', { skills: ['unix', 'git'] });
    assert.deepEqual(r.json().item.skills.sort(), ['git', 'unix']);
    // Create + delete a certification objective
    r = await as('POST', '/api/admin/objectives', { id: 'd1.99', domain_id: 'd1', text: 'New objective from the 2026 guide', ord: 99 });
    assert.equal(r.statusCode, 200);
    assert.equal((await as('DELETE', '/api/admin/objectives/d1.99')).statusCode, 200);
    assert.equal((await as('POST', '/api/admin/objectives', { id: '../bad', domain_id: 'd1', text: 'x' })).statusCode, 400);
  });
});

describe('trainer role (E8)', () => {
  it('can follow learners but not edit content', async () => {
    const admin = await login('admin@learndbt.dev', 'admin1234');
    await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'coach@x.io', name: 'Coach', password: 'longenough', consent: true } });
    const coachId = db.get("SELECT id FROM users WHERE email = 'coach@x.io'")!.id;
    assert.equal((await admin('POST', '/api/admin/requests/approve', { user_ids: [coachId] })).statusCode, 200);
    assert.equal((await admin('PATCH', `/api/admin/users/${coachId}`, { role: 'trainer' })).statusCode, 200);
    assert.equal((await admin('PATCH', `/api/admin/users/${coachId}`, { role: 'superuser' })).statusCode, 400);
    const coach = await login('coach@x.io', 'longenough');
    assert.equal((await coach('GET', '/api/admin/users')).statusCode, 200);
    assert.equal((await coach('GET', '/api/admin/modules')).statusCode, 403);
    assert.equal((await coach('PATCH', `/api/admin/users/${coachId}`, { role: 'admin' })).statusCode, 403);
    const learnerId = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'")!.id;
    // Authorised, but the Workspace Service is not running in unit tests → 503, never 403.
    assert.equal((await coach('POST', `/api/admin/users/${learnerId}/workspace`)).statusCode, 503);
    const learner = await login('demo@learndbt.dev', 'demo1234');
    assert.equal((await learner('GET', '/api/admin/workspaces')).statusCode, 403);
    assert.equal((await learner('POST', `/api/admin/users/${coachId}/workspace`)).statusCode, 403);
  });
});

