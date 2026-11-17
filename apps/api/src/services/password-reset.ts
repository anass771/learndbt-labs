/**
 * Password reset links. The token is random and only its SHA-256 hash is stored; a link can be used once and expires
 * after one hour. Using a link signs the user out everywhere (every session is deleted).
 */
import crypto from 'node:crypto';
import type { Db } from '../db.js';
import { config } from '../config.js';
import { hashPassword } from '../auth.js';

export const RESET_MINUTES = 60;
/** The link in the "access approved" email lives longer: the learner may read it days later. */
export const WELCOME_DAYS = 7;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const sqlTime = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

/** At most this many links per account per hour, and per IP address per hour (the answer to the visitor never changes). */
const PER_ACCOUNT = 3;
const PER_IP = 10;
const ipHits = new Map<string, number[]>();
export function ipAllowed(ip: string, now = Date.now()) {
  const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (hits.length >= PER_IP) { ipHits.set(ip, hits); return false; }
  hits.push(now); ipHits.set(ip, hits);
  return true;
}
export const resetIpLimits = () => ipHits.clear();

export function accountAllowed(db: Db, userId: number) {
  const n = db.get("SELECT COUNT(*) n FROM password_resets WHERE user_id = ? AND created_at > datetime('now','-1 hour') AND created_by IS NULL", userId)?.n ?? 0;
  return n < PER_ACCOUNT;
}

/** Creates a link for a user (older unused links stop working). Returns the token, to put in the link. */
export function createResetToken(db: Db, userId: number, createdBy: number | null = null, minutes = RESET_MINUTES) {
  db.run("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL", userId);
  const token = crypto.randomBytes(32).toString('base64url');
  db.run('INSERT INTO password_resets (token_hash, user_id, expires_at, created_by) VALUES (?,?,?,?)',
    sha256(token), userId, sqlTime(Date.now() + minutes * 60_000), createdBy);
  return token;
}

export const resetLink = (token: string) => `${config.publicUrl}/reset-password?token=${encodeURIComponent(token)}`;

const find = (db: Db, token: string) => db.get(
  "SELECT r.*, u.email, u.name FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > datetime('now')", sha256(token));

export const resetTokenValid = (db: Db, token: string) => !!(token && find(db, token));

/** Sets the new password when the link is valid. Returns the user, or null when the link is invalid, used or expired. */
export function useResetToken(db: Db, token: string, password: string) {
  const row = token ? find(db, token) : undefined;
  if (!row) return null;
  db.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), row.user_id);
  db.run("UPDATE password_resets SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL", row.user_id);
  db.run('DELETE FROM auth_sessions WHERE user_id = ?', row.user_id);
  return { id: row.user_id as number, email: row.email as string, name: row.name as string };
}
