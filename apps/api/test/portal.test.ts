/**
 * Account approval workflow, admin portal, emails and GDPR.
 * Emails go through a real SMTP conversation with a local test server (smtp-server).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import nodemailer from 'nodemailer';
import { SMTPServer } from 'smtp-server';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { processOutbox, setTransportForTests } from '../src/services/mailer.js';
import { renderEmail } from '../src/services/emails.js';

config.workspaceInternalUrl = 'http://127.0.0.1:9';
config.adminNotifyEmail = 'contact@learndbtlabs.com';
config.publicUrl = 'https://training.learndbtlabs.com';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

// Local SMTP server capturing every message.
const received: { from: string; to: string[]; raw: string }[] = [];
const smtp = new SMTPServer({
  authOptional: true, disabledCommands: ['STARTTLS'], logger: false,
  onData(stream, session, cb) {
    let raw = '';
    stream.on('data', (c) => { raw += c.toString(); });
    stream.on('end', () => { received.push({ from: session.envelope.mailFrom ? (session.envelope.mailFrom as any).address : '', to: session.envelope.rcptTo.map((r) => r.address), raw }); cb(); });
  },
});
let smtpPort = 0;
before(async () => {
  await new Promise<void>((res) => smtp.listen(0, '127.0.0.1', () => res()));
  smtpPort = (smtp.server.address() as any).port;
  setTransportForTests(nodemailer.createTransport({ host: '127.0.0.1', port: smtpPort, secure: false, ignoreTLS: true }));
});
after(() => { setTransportForTests(null); smtp.close(); });

async function session(email: string, password: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  assert.equal(r.statusCode, 200, r.body);
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  return (method: string, url: string, payload?: unknown) =>
    app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}) } });
}
const register = (email: string, extra: Record<string, unknown> = {}) => app.inject({
  method: 'POST', url: '/api/auth/register',
  payload: { email, name: 'Léa <Martin>', password: 'longenough', consent: true, company: 'Acme', job_title: 'Data analyst', motivation: 'Pass the certification', locale: 'fr', ...extra },
});
const outbox = (template: string, to?: string) => db.all('SELECT * FROM email_outbox WHERE template = ?' + (to ? ' AND to_addr = ?' : ''), ...(to ? [template, to] : [template]));

describe('registration → pending', () => {
  it('requires GDPR consent', async () => {
    const r = await register('noconsent@x.io', { consent: false });
    assert.equal(r.statusCode, 400);
  });

  it('creates a pending account that cannot use the platform', async () => {
    const r = await register('lea@x.io');
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().user.status, 'pending');
    const lea = await session('lea@x.io', 'longenough');
    assert.equal((await lea('GET', '/api/auth/me')).json().user.status, 'pending');
    const blocked = await lea('GET', '/api/me/dashboard');
    assert.equal(blocked.statusCode, 403);
    assert.equal(blocked.json().code, 'ACCOUNT_PENDING');
    assert.equal((await lea('POST', '/api/workspace/ide', {})).statusCode, 403, 'no VS Code environment before approval');
    assert.equal((await lea('POST', '/api/labs/lab-c03-git/start')).statusCode, 403);
  });

  it('queues a confirmation for the learner and a notification for contact@', async () => {
    const mine = outbox('request_received', 'lea@x.io');
    assert.equal(mine.length, 1);
    assert.match(mine[0].subject, /bien été reçue/);
    const admin = outbox('admin_new_request', 'contact@learndbtlabs.com');
    assert.equal(admin.length, 1);
    assert.match(admin[0].html, /Acme/);
    assert.ok(admin[0].html.includes('L&eacute;a') || admin[0].html.includes('Léa &lt;Martin&gt;'), 'user input is escaped');
    assert.ok(!admin[0].html.includes('<Martin>'));
  });
});

describe('admin approval', () => {
  let admin: Awaited<ReturnType<typeof session>>;
  let leaId: number;
  before(async () => { admin = await session('admin@learndbt.dev', 'admin1234'); leaId = db.get("SELECT id FROM users WHERE email = 'lea@x.io'")!.id; });

  it('is reserved to admins', async () => {
    const demo = await session('demo@learndbt.dev', 'demo1234');
    assert.equal((await demo('GET', '/api/admin/requests')).statusCode, 403);
    assert.equal((await demo('POST', '/api/admin/requests/approve', { user_ids: [leaId] })).statusCode, 403);
  });

  it('lists pending requests with their details', async () => {
    const r = (await admin('GET', '/api/admin/requests')).json();
    const lea = r.requests.find((x: any) => x.email === 'lea@x.io');
    assert.equal(lea.company, 'Acme');
    assert.equal(lea.motivation, 'Pass the certification');
    assert.equal((await admin('GET', '/api/admin/overview')).json().pending >= 1, true);
  });

  it('approves with a plan, a cohort and a personal message, and emails a congratulation in French', async () => {
    const c = (await admin('POST', '/api/admin/cohorts', { name: 'Promo janvier 2027', start_date: '2027-01-10' })).json().cohort;
    const r = await admin('POST', '/api/admin/requests/approve', { user_ids: [leaId], plan_id: 'certification', cohort_id: c.id, message: 'Bienvenue dans la promo !' });
    assert.equal(r.json().approved, 1);
    const u = db.get('SELECT status, cohort_id FROM users WHERE id = ?', leaId)!;
    assert.equal(u.status, 'active');
    assert.equal(u.cohort_id, c.id);
    const lea = await session('lea@x.io', 'longenough');
    const me = (await lea('GET', '/api/auth/me')).json().user;
    assert.equal(me.has_session, true, 'the plan chosen by the admin is ready, no onboarding needed');
    assert.equal((await lea('GET', '/api/me/dashboard')).statusCode, 200);
    const mail = outbox('approved', 'lea@x.io')[0];
    assert.match(mail.subject, /Bienvenue sur LearnDBT Labs/);
    assert.match(mail.html, /Félicitations/);
    assert.match(mail.html, /Certification/);
    assert.match(mail.html, /Promo janvier 2027/);
    assert.match(mail.html, /Bienvenue dans la promo !/);
    assert.match(mail.html, /https:\/\/training\.learndbtlabs\.com\/login/);
    assert.match(mail.html, /Choisir mon mot de passe/);
    assert.match(mail.text, /Choisir mon mot de passe: https:\/\/training\.learndbtlabs\.com\/reset-password\?token=/);
  });

  it('the approval email carries a link to choose a password (single use, 7 days); the one chosen at sign-up works until then', async () => {
    const mail = outbox('approved', 'lea@x.io')[0];
    const token = mail.text.match(/reset-password\?token=([A-Za-z0-9_-]+)/)![1];
    assert.equal((await app.inject({ method: 'GET', url: `/api/auth/reset-check?token=${token}` })).json().valid, true);
    const row = db.get('SELECT expires_at FROM password_resets WHERE token_hash IS NOT NULL ORDER BY rowid DESC LIMIT 1')!;
    assert.ok(new Date(row.expires_at.replace(' ', 'T') + 'Z').getTime() > Date.now() + 6 * 86_400_000, 'valid for about 7 days');
    const set = await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token, password: 'brand-new-pass' } });
    assert.equal(set.statusCode, 200, set.body);
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token, password: 'again-again' } })).statusCode, 400, 'a link works once');
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'lea@x.io', password: 'longenough' } })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'lea@x.io', password: 'brand-new-pass' } })).statusCode, 200);
  });

  it('forgot password: same answer for any address, a link by email, 8+ characters, and limits per account', async () => {
    const ok = (email: string) => app.inject({ method: 'POST', url: '/api/auth/forgot', payload: { email } });
    assert.deepEqual((await ok('nobody@nowhere.io')).json(), { ok: true });
    assert.equal(outbox('password_reset', 'nobody@nowhere.io').length, 0, 'no email for an unknown address');
    assert.deepEqual((await ok('lea@x.io')).json(), { ok: true });
    const mail = outbox('password_reset', 'lea@x.io').slice(-1)[0];
    assert.match(mail.text, /reset-password\?token=/);
    const token = mail.text.match(/reset-password\?token=([A-Za-z0-9_-]+)/)![1];
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token, password: 'short' } })).statusCode, 400);
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/reset', payload: { token, password: 'longenough' } })).statusCode, 200, 'restores the password the other tests use');
    assert.equal((await app.inject({ method: 'GET', url: '/api/auth/reset-check?token=nope' })).json().valid, false);
    for (let i = 0; i < 4; i++) await ok('lea@x.io');
    assert.ok(outbox('password_reset', 'lea@x.io').length <= 3, 'at most 3 links an hour per account');
  });

  it('sends the queued emails through SMTP', async () => {
    await processOutbox(db, 50);
    const rows = db.all('SELECT status FROM email_outbox');
    assert.ok(rows.length >= 3 && rows.every((r) => r.status === 'sent'), JSON.stringify(rows));
    assert.ok(received.length >= 3, 'delivered to the SMTP server');
    assert.ok(received.some((m) => m.to.includes('contact@learndbtlabs.com')), 'admin notified');
    const congrats = received.find((m) => m.to.includes('lea@x.io') && /Subject: =\?UTF-8\?/i.test(m.raw) && /F=C3=A9licitations|Félicitations/.test(m.raw));
    assert.ok(congrats, 'congratulation email delivered over SMTP');
    assert.equal(db.get("SELECT count(*) n FROM email_outbox WHERE status = 'pending'")!.n, 0);
  });

  it('rejects in bulk with a reason, and the account stays blocked', async () => {
    await register('bob@x.io', { locale: 'en' });
    await register('eve@x.io', { locale: 'en' });
    const ids = db.all("SELECT id FROM users WHERE email IN ('bob@x.io','eve@x.io')").map((r) => r.id);
    const r = await admin('POST', '/api/admin/requests/reject', { user_ids: ids, reason: 'Session is full' });
    assert.equal(r.json().rejected, 2);
    const mail = outbox('rejected', 'bob@x.io')[0];
    assert.match(mail.subject, /access request/);
    assert.match(mail.html, /Session is full/);
    const bob = await session('bob@x.io', 'longenough');
    assert.equal((await bob('GET', '/api/auth/me')).json().user.status, 'rejected');
    assert.equal((await bob('GET', '/api/me/dashboard')).statusCode, 403);
  });

  it('suspends and reactivates a learner, logging everything in the audit trail', async () => {
    assert.equal((await admin('POST', `/api/admin/learners/${leaId}/status`, { status: 'suspended', reason: 'End of session' })).statusCode, 200);
    assert.equal(db.get('SELECT count(*) n FROM auth_sessions WHERE user_id = ?', leaId)!.n, 0, 'sessions revoked');
    assert.equal(outbox('suspended', 'lea@x.io').length, 1);
    await admin('POST', `/api/admin/learners/${leaId}/status`, { status: 'active' });
    assert.equal(outbox('reactivated', 'lea@x.io').length, 1);
    const actions = (await admin('GET', '/api/admin/audit')).json().entries.map((e: any) => e.action);
    for (const a of ['account.requested', 'account.approved', 'account.rejected', 'account.suspended', 'account.reactivated', 'cohort.created']) assert.ok(actions.includes(a), a);
  });

  it('shows learners, their detail sheet and cohort statistics', async () => {
    const list = (await admin('GET', '/api/admin/learners?search=lea@x.io')).json().learners;
    assert.equal(list.length, 1);
    assert.equal(list[0].plan, 'Certification');
    assert.equal(list[0].cohort, 'Promo janvier 2027');
    const d = (await admin('GET', `/api/admin/learners/${leaId}`)).json();
    assert.ok(d.modules.length > 0);
    assert.equal(d.user.company, 'Acme');
    assert.ok(d.certification.domains.length === 8);
    assert.ok(d.audit.length >= 3);
    const cohorts = (await admin('GET', '/api/admin/cohorts')).json().cohorts;
    assert.equal(cohorts.find((c: any) => c.name === 'Promo janvier 2027').members, 1);
  });

  it('lets a trainer read learners but not approve or change statuses', async () => {
    await register('coach2@x.io');
    const coachId = db.get("SELECT id FROM users WHERE email = 'coach2@x.io'")!.id;
    await admin('POST', '/api/admin/requests/approve', { user_ids: [coachId] });
    await admin('PATCH', `/api/admin/learners/${coachId}`, { role: 'trainer' });
    const coach = await session('coach2@x.io', 'longenough');
    assert.equal((await coach('GET', '/api/admin/learners')).statusCode, 200);
    assert.equal((await coach('GET', `/api/admin/learners/${leaId}`)).statusCode, 200);
    assert.equal((await coach('GET', '/api/admin/requests')).statusCode, 403);
    assert.equal((await coach('POST', `/api/admin/learners/${leaId}/status`, { status: 'suspended' })).statusCode, 403);
    assert.equal((await coach('GET', '/api/admin/audit')).statusCode, 403);
  });

  it('reports SMTP problems on the test email instead of failing silently', async () => {
    setTransportForTests(nodemailer.createTransport({ host: '127.0.0.1', port: 9, secure: false, connectionTimeout: 1000 }));
    const r = (await admin('POST', '/api/admin/emails/test', { to: 'admin@learndbt.dev' })).json();
    assert.equal(r.ok, false);
    assert.ok(r.error);
    setTransportForTests(nodemailer.createTransport({ host: '127.0.0.1', port: smtpPort, secure: false, ignoreTLS: true }));
    assert.equal((await admin('POST', '/api/admin/emails/test', { to: 'admin@learndbt.dev' })).json().ok, true);
  });
});

describe('GDPR', () => {
  it('exports and deletes a learner, anonymising the audit trail', async () => {
    const admin = await session('admin@learndbt.dev', 'admin1234');
    const id = db.get("SELECT id FROM users WHERE email = 'lea@x.io'")!.id;
    const exp = (await admin('GET', `/api/admin/learners/${id}/export`)).json();
    assert.equal(exp.account.email, 'lea@x.io');
    assert.ok(Array.isArray(exp.learning_sessions));
    assert.equal((await admin('DELETE', `/api/admin/learners/${id}`)).statusCode, 200);
    assert.equal(db.get('SELECT count(*) n FROM users WHERE id = ?', id)!.n, 0);
    assert.equal(db.get('SELECT count(*) n FROM learning_sessions WHERE user_id = ?', id)!.n, 0, 'cascade');
    assert.equal(db.get("SELECT count(*) n FROM audit_log WHERE target_email = 'lea@x.io'")!.n, 0, 'email removed from the audit trail');
  });

  it('lets users delete their own account with their password', async () => {
    await register('self@x.io');
    const me = await session('self@x.io', 'longenough');
    assert.equal((await me('POST', '/api/me/delete', { password: 'wrong' })).statusCode, 400);
    assert.equal((await me('POST', '/api/me/delete', { password: 'longenough' })).statusCode, 200);
    assert.equal(db.get("SELECT count(*) n FROM users WHERE email = 'self@x.io'")!.n, 0);
  });
});

describe('email templates', () => {
  it('render in both languages with a text alternative', () => {
    for (const locale of ['fr', 'en'] as const) {
      const m = renderEmail('approved', locale, { name: 'Anass', email: 'a@x.io', plan: 'Analytics Engineer' });
      assert.ok(m.subject && m.html.includes('<html') && m.text.includes('Analytics Engineer'));
      assert.ok(!m.text.includes('<strong>'));
    }
  });
});
