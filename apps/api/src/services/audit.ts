import type { Db } from '../db.js';
import { json } from '../db.js';

export interface Actor { id: number; email: string }

/** Appends an entry to the audit log (who did what, to whom, when). */
export function audit(db: Db, actor: Actor | null, action: string, target?: { id: number; email?: string } | null, details: Record<string, unknown> = {}) {
  const email = target?.email ?? (target ? db.get('SELECT email FROM users WHERE id = ?', target.id)?.email : null);
  db.run('INSERT INTO audit_log (actor_id, actor_email, action, target_user_id, target_email, details) VALUES (?,?,?,?,?,?)',
    actor?.id ?? null, actor?.email ?? null, action, target?.id ?? null, email ?? null, json.str(details));
}
