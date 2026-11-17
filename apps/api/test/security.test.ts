/** Hardening: sign-in limits, headers, one-time links removed from the archive, open redirects. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { config } from '../src/config.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { enqueueEmail, processOutbox, setTransportForTests } from '../src/services/mailer.js';
import { resetRateLimits } from '../src/services/rate-limit.js';

config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);
const login = (email: string, password: string, ip = '10.0.0.1') =>
  app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password }, remoteAddress: ip });

describe('hardening', () => {
  it('limits failed sign-ins per account (10 per 15 minutes); a success is never counted', async () => {
    resetRateLimits();
    for (let i = 0; i < 3; i++) assert.equal((await login('demo@learndbt.dev', 'wrong-password')).statusCode, 401);
    assert.equal((await login('demo@learndbt.dev', 'demo1234')).statusCode, 200, 'the right password still works below the limit');
    for (let i = 0; i < 10; i++) await login('victim@x.io', 'nope');
    const blocked = await login('victim@x.io', 'nope');
    assert.equal(blocked.statusCode, 429);
    assert.match(blocked.json().error, /Too many/);
    // the limit is for that account: another one is not affected
    assert.equal((await login('demo@learndbt.dev', 'demo1234')).statusCode, 200);
  });

  it('limits failed sign-ins per IP address (60 per 15 minutes)', async () => {
    resetRateLimits();
    for (let i = 0; i < 60; i++) await login(`user${i}@x.io`, 'nope', '10.9.9.9');
    assert.equal((await login('another@x.io', 'nope', '10.9.9.9')).statusCode, 429);
    assert.equal((await login('demo@learndbt.dev', 'demo1234', '10.9.9.9')).statusCode, 429, 'even a good password waits: the address is blocked');
    assert.equal((await login('demo@learndbt.dev', 'demo1234', '10.1.1.1')).statusCode, 200, 'another address is fine');
  });

  it('limits sign-up requests per IP address', async () => {
    resetRateLimits();
    let last = 0;
    for (let i = 0; i < 21; i++) {
      last = (await app.inject({ method: 'POST', url: '/api/auth/register', remoteAddress: '10.7.7.7',
        payload: { email: `bulk${i}@x.io`, name: 'Bulk User', password: 'longenough', consent: true } })).statusCode;
    }
    assert.equal(last, 429);
  });

  it('behind Caddy + nginx (TRUST_PROXY=2), the client address is the one Caddy saw, not one made up by the visitor', async () => {
    const saved = config.trustProxy;
    config.trustProxy = 2;
    const proxied = buildApp(new Db(':memory:'));
    proxied.get('/api/test-ip', async (req) => ({ ip: req.ip }));
    await proxied.listen({ port: 0, host: '127.0.0.1' });
    const port = (proxied.server.address() as any).port;
    const ip = async (xff: string) => (await (await fetch(`http://127.0.0.1:${port}/api/test-ip`, { headers: { 'x-forwarded-for': xff } })).json()).ip;
    try {
      assert.equal(await ip('1.2.3.4, 10.0.0.2'), '1.2.3.4', 'client, then Caddy');
      assert.equal(await ip('6.6.6.6, 1.2.3.4, 10.0.0.2'), '1.2.3.4', 'an address sent by the visitor is ignored');
    } finally { await proxied.close(); config.trustProxy = saved; }
  });

  it('adds security headers to API answers and never caches them', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.equal(r.headers['cache-control'], 'no-store');
  });

  it('removes the one-time password link from the archive once the email is sent', async () => {
    const sent: { to: string; text: string }[] = [];
    setTransportForTests({ sendMail: async (m: any) => { sent.push({ to: String(m.to), text: String(m.text) }); return {}; } } as any);
    config.smtp.host = 'smtp.test';
    db.run('DELETE FROM email_outbox');
    const id = enqueueEmail(db, 'someone@x.io', 'password_reset', 'en', { name: 'Someone', link: 'https://x.io/reset-password?token=SECRETTOKEN123', minutes: 60 })!;
    await processOutbox(db, 10);
    assert.match(sent.find((m) => m.to === 'someone@x.io')!.text, /token=SECRETTOKEN123/, 'the recipient got the real link');
    const row = db.get('SELECT html, text, status FROM email_outbox WHERE id = ?', id)!;
    assert.equal(row.status, 'sent');
    assert.ok(!row.html.includes('SECRETTOKEN123') && !row.text.includes('SECRETTOKEN123'), 'the archive does not keep it');
    setTransportForTests(null);
    config.smtp.host = '';
  });
});
