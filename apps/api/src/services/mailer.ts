/**
 * Email sending through SMTP (noreply@learndbtlabs.com on the Namecheap hosting).
 * Emails are first written to the `email_outbox` table, then sent by a background
 * worker with retries (1, 5, 15, 60 min, then 6 h) — an SMTP outage never blocks an
 * admin action, and every email stays visible in the admin portal.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config.js';
import type { Db } from '../db.js';
import { type EmailVars, type Locale, renderEmail, type Template } from './emails.js';

let transport: Transporter | null = null;
let transportOverride: Transporter | null = null;

export const smtpConfigured = () => !!transportOverride || (!!config.smtp.host && !!config.smtp.user && !!config.smtp.password);

function getTransport(): Transporter {
  if (transportOverride) return transportOverride;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.password },
      connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
    });
  }
  return transport;
}

/** Tests inject a transport (e.g. a local SMTP server); null restores the configured one. */
export function setTransportForTests(t: Transporter | null) { transportOverride = t; transport = null; }

export const toLocale = (l: unknown): Locale => (l === 'fr' ? 'fr' : 'en');

export function enqueueEmail(db: Db, to: string, template: Template, locale: Locale, vars: EmailVars) {
  if (!to) return null;
  const m = renderEmail(template, locale, vars);
  const r = db.run('INSERT INTO email_outbox (to_addr, template, locale, subject, html, text) VALUES (?,?,?,?,?,?)', to, template, locale, m.subject, m.html, m.text);
  return Number(r.lastInsertRowid);
}

async function deliver(row: { to_addr: string; subject: string; html: string; text: string }) {
  await getTransport().sendMail({
    from: config.mailFrom,
    to: row.to_addr,
    replyTo: config.mailReplyTo || undefined,
    subject: row.subject,
    html: row.html,
    text: row.text,
  });
}

const BACKOFF_MIN = [1, 5, 15, 60, 360];
const MAX_ATTEMPTS = 6;

/** Once an email is sent, the one-time password links it contained are removed from the archive (they would still work until used). */
function scrubLinks(db: Db, row: { id: number; html?: string; text?: string }) {
  const re = /(reset-password\?token=)[A-Za-z0-9_%-]+/g;
  if (!/reset-password\?token=/.test(`${row.html ?? ''}${row.text ?? ''}`)) return;
  db.run('UPDATE email_outbox SET html = ?, text = ? WHERE id = ?', String(row.html ?? '').replace(re, '$1…'), String(row.text ?? '').replace(re, '$1…'), row.id);
}

/** Sends due emails. Returns the number sent. */
export async function processOutbox(db: Db, limit = 20) {
  if (!smtpConfigured()) return 0;
  const due = db.all(
    "SELECT * FROM email_outbox WHERE status = 'pending' AND next_attempt_at <= datetime('now') ORDER BY id LIMIT ?", limit);
  let sent = 0;
  for (const row of due) {
    try {
      await deliver(row);
      db.run("UPDATE email_outbox SET status = 'sent', sent_at = datetime('now'), attempts = attempts + 1, last_error = NULL WHERE id = ?", row.id);
      scrubLinks(db, row);
      sent++;
    } catch (e) {
      const attempts = row.attempts + 1;
      const wait = BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)];
      db.run(`UPDATE email_outbox SET attempts = ?, last_error = ?, status = ?, next_attempt_at = datetime('now', ?) WHERE id = ?`,
        attempts, String((e as Error).message).slice(0, 500), attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', `+${wait} minutes`, row.id);
    }
  }
  return sent;
}

/** Immediate send, used by the "send a test email" button (reports the SMTP error directly). */
export async function sendNow(db: Db, to: string, template: Template, locale: Locale, vars: EmailVars) {
  const id = enqueueEmail(db, to, template, locale, vars)!;
  const row = db.get('SELECT * FROM email_outbox WHERE id = ?', id)!;
  try {
    await deliver(row);
    db.run("UPDATE email_outbox SET status = 'sent', sent_at = datetime('now'), attempts = 1 WHERE id = ?", id);
    scrubLinks(db, row);
    return { ok: true as const, id };
  } catch (e) {
    db.run("UPDATE email_outbox SET status = 'failed', attempts = 1, last_error = ? WHERE id = ?", String((e as Error).message).slice(0, 500), id);
    return { ok: false as const, id, error: (e as Error).message };
  }
}

export function startOutboxWorker(db: Db, everyMs = 30_000) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try { await processOutbox(db); } catch { /* logged per email */ } finally { running = false; }
  };
  const t = setInterval(tick, everyMs);
  t.unref();
  setTimeout(tick, 2_000).unref();
  return () => clearInterval(t);
}
