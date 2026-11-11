/** Public discussions under lessons and lab steps: visibility, replies, moderation, reports, GDPR. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { deleteUserData, exportUserData } from '../src/services/privacy.js';

config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

async function session(email: string, password: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  assert.equal(r.statusCode, 200, r.body);
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  return async (method: string, url: string, payload?: unknown) => {
    const res = await app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}) } });
    return { status: res.statusCode, body: res.json() as any };
  };
}
async function learner(email: string, status = 'active') {
  const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, name: email.split('@')[0], password: 'longenough', consent: true } });
  assert.equal(r.statusCode, 200, r.body);
  db.run('UPDATE users SET status = ? WHERE email = ?', status, email);
  return session(email, 'longenough');
}

const lessonId = db.get('SELECT id FROM lessons ORDER BY id LIMIT 1').id as string;
const lab = db.get('SELECT id, data FROM labs ORDER BY id LIMIT 1');
const stepId = JSON.parse(lab.data).steps[0].id as string;
const LESSON = `lesson:${lessonId}`;
const STEP = `lab:${lab.id}:${stepId}`;

describe('discussions', async () => {
  const demo = await session('demo@learndbt.dev', 'demo1234');
  const admin = await session('admin@learndbt.dev', 'admin1234');
  const other = await learner('other@x.io');
  let questionId = 0;
  let replyId = 0;

  it('is reserved to approved accounts and to existing lessons / lab steps', async () => {
    const pending = await learner('pending@x.io', 'pending');
    assert.equal((await pending('GET', `/api/discussions?target=${LESSON}`)).status, 403);
    assert.equal((await demo('GET', '/api/discussions?target=lesson:nope')).status, 404);
    assert.equal((await demo('GET', `/api/discussions?target=lab:${lab.id}:nope`)).status, 404);
    assert.equal((await demo('POST', '/api/discussions', { target: LESSON, body: '   ' })).status, 400);
    assert.equal((await demo('POST', '/api/discussions', { target: LESSON, body: 'x'.repeat(9000) })).status, 400);
  });

  it('publishes a question with code that every user sees', async () => {
    const body = 'Why does this fail?\n\n```sql\nselect * from {{ ref(\'stg_orders\') }}\n```';
    const r = await demo('POST', '/api/discussions', { target: STEP, body });
    assert.equal(r.status, 200);
    questionId = r.body.id;
    const seen = await other('GET', `/api/discussions?target=${STEP}`);
    assert.equal(seen.body.threads.length, 1);
    assert.equal(seen.body.threads[0].body, body);
    assert.equal(seen.body.threads[0].author.name, 'Anass');
    assert.equal(seen.body.threads[0].mine, false);
    assert.equal(seen.body.can_moderate, false);
    const counts = await other('GET', `/api/discussions/counts?prefix=lab:${lab.id}:`);
    assert.equal(counts.body.counts[STEP], 1);
  });

  it('threads replies one level deep and lets the author edit and resolve', async () => {
    const r = await other('POST', '/api/discussions', { target: STEP, parent_id: questionId, body: ':::spoiler\n```sql\nselect 1\n```\n:::' });
    assert.equal(r.status, 200);
    replyId = r.body.id;
    const nested = await demo('POST', '/api/discussions', { target: STEP, parent_id: replyId, body: 'Thanks!' });
    assert.equal(nested.body.parent_id, questionId);
    assert.equal((await demo('POST', '/api/discussions', { target: LESSON, parent_id: questionId, body: 'wrong target' })).status, 404);
    assert.equal((await other('PATCH', `/api/discussions/${questionId}`, { body: 'hijack' })).status, 403);
    assert.equal((await demo('PATCH', `/api/discussions/${questionId}`, { body: 'Why does this fail? (edited)' })).body.edited_at !== null, true);
    assert.equal((await other('POST', `/api/discussions/${questionId}/resolve`, {})).status, 403);
    assert.equal((await demo('POST', `/api/discussions/${questionId}/resolve`, {})).body.resolved, true);
    const t = (await other('GET', `/api/discussions?target=${STEP}`)).body.threads[0];
    assert.equal(t.replies.length, 2);
  });

  it('lets trainers pin an answer, and hide a reported message', async () => {
    assert.equal((await other('POST', `/api/discussions/${replyId}/moderate`, { action: 'pin' })).status, 403);
    assert.equal((await admin('POST', `/api/discussions/${replyId}/moderate`, { action: 'pin' })).body.pinned, true);

    const spam = (await other('POST', '/api/discussions', { target: LESSON, body: 'buy cheap stuff' })).body.id;
    assert.equal((await other('POST', `/api/discussions/${spam}/report`, {})).status, 400); // not your own
    assert.equal((await demo('POST', `/api/discussions/${spam}/report`, { reason: 'spam' })).status, 200);
    const queue = await admin('GET', '/api/admin/discussions?filter=reported');
    assert.equal(queue.body.counts.reported, 1);
    assert.equal(queue.body.posts[0].report_reasons[0].reason, 'spam');
    assert.match(queue.body.posts[0].where.url, /^\/app\/lessons\//);
    assert.equal((await admin('GET', '/api/admin/overview')).body.discussions.reported, 1);

    await admin('POST', `/api/discussions/${spam}/moderate`, { action: 'hide', reason: 'Spam' });
    assert.equal((await demo('GET', `/api/discussions?target=${LESSON}`)).body.threads.length, 0);
    const forAuthor = (await other('GET', `/api/discussions?target=${LESSON}`)).body.threads[0];
    assert.equal(forAuthor.hidden, true);
    assert.equal(forAuthor.hidden_reason, 'Spam');
    assert.equal((await admin('GET', `/api/discussions?target=${LESSON}`)).body.threads[0].body, 'buy cheap stuff');
    assert.equal((await admin('GET', '/api/admin/discussions?filter=reported')).body.counts.reported, 0);
    assert.ok(db.get("SELECT 1 x FROM audit_log WHERE action = 'discussion.hide'"));
  });

  it('keeps answers readable when a question is deleted, and erases messages with the account', async () => {
    assert.equal((await other('DELETE', `/api/discussions/${questionId}`)).status, 403);
    assert.equal((await demo('DELETE', `/api/discussions/${questionId}`)).status, 200);
    let t = (await other('GET', `/api/discussions?target=${STEP}`)).body.threads[0];
    assert.equal(t.deleted, true);
    assert.equal(t.body, '');
    assert.equal(t.replies.length, 2);

    const uid = db.get("SELECT id FROM users WHERE email = 'other@x.io'").id;
    assert.equal(exportUserData(db, uid)!.discussion_posts.length, 2);
    await deleteUserData(db, uid);
    t = (await demo('GET', `/api/discussions?target=${STEP}`)).body.threads[0];
    assert.equal(t.replies.length, 1);
    assert.equal(t.replies[0].body, 'Thanks!');
    assert.equal(db.get('SELECT count(*) n FROM discussion_posts WHERE user_id IS NULL AND body <> \'\'').n, 0);
  });
});

describe('discussion images', async () => {
  const user = await learner('images@x.io');
  // 1×1 transparent PNG
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

  it('stores a pasted image and serves it to signed-in users only', async () => {
    const r = await user('POST', '/api/discussions/images', { data: `data:image/png;base64,${PNG}` });
    assert.equal(r.status, 200);
    assert.match(r.body.url, /^\/api\/discussions\/images\/[a-f0-9]{32}$/);
    assert.equal(r.body.mime, 'image/png');
    const cookie = (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'images@x.io', password: 'longenough' } })).headers['set-cookie'];
    const img = await app.inject({ method: 'GET', url: r.body.url, headers: { cookie: String(cookie).split(';')[0] } });
    assert.equal(img.statusCode, 200);
    assert.equal(img.headers['content-type'], 'image/png');
    assert.equal(img.headers['x-content-type-options'], 'nosniff');
    assert.equal(img.rawPayload.length, Buffer.from(PNG, 'base64').length);
    assert.equal((await app.inject({ method: 'GET', url: r.body.url })).statusCode, 401);
  });

  it('rejects anything that is not a PNG, JPEG, GIF or WebP image', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>').toString('base64');
    assert.equal((await user('POST', '/api/discussions/images', { data: `data:image/png;base64,${svg}` })).status, 415);
    assert.equal((await user('POST', '/api/discussions/images', { data: '' })).status, 400);
    const pending = await learner('pending-img@x.io', 'pending');
    assert.equal((await pending('POST', '/api/discussions/images', { data: PNG })).status, 403);
  });
});
