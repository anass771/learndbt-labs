import type { Db } from '../db.js';
import { json } from '../db.js';

/** Resolves the module list of a plan (custom plans need an explicit module list). */
export function planModules(db: Db, planId: string, customModules: string[] = []) {
  const plan = db.get('SELECT * FROM training_plans WHERE id = ?', planId);
  if (!plan) throw new Error('Unknown training plan');
  if (plan.is_custom) {
    const valid = new Set(db.all("SELECT id FROM modules WHERE status = 'published'").map((r) => r.id));
    const order = new Map(db.all('SELECT id, ord FROM modules').map((r) => [r.id, r.ord]));
    const ids = [...new Set(customModules)].filter((id) => valid.has(id)).sort((a, b) => order.get(a)! - order.get(b)!);
    if (!ids.length) throw new Error('Pick at least one module for a custom plan');
    return { plan, moduleIds: ids };
  }
  return { plan, moduleIds: db.all('SELECT module_id FROM plan_modules WHERE plan_id = ? ORDER BY ord', plan.id).map((r) => r.module_id as string) };
}

/** Archives the current learning session (history is kept) and starts a new one on `planId`. */
export function startLearningSession(db: Db, uid: number, planId: string, opts: {
  module_ids?: string[]; level?: string; known_skills?: string[]; goal?: string; weekly_hours?: number | null; target_date?: string | null;
} = {}) {
  const { plan, moduleIds } = planModules(db, planId, opts.module_ids);
  const previous = db.get("SELECT starting_point FROM learning_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", uid);
  const start = opts.level || opts.known_skills || opts.goal
    ? { level: opts.level ?? 'beginner', known_skills: opts.known_skills ?? [], goal: opts.goal ?? '' }
    : json.parse(previous?.starting_point, { level: 'beginner', known_skills: [], goal: '' });
  db.tx(() => {
    db.run("UPDATE learning_sessions SET status = 'archived' WHERE user_id = ? AND status = 'active'", uid);
    db.run('INSERT INTO learning_sessions (user_id, plan_id, module_ids, starting_point, weekly_hours, target_date) VALUES (?,?,?,?,?,?)',
      uid, plan.id, json.str(moduleIds), json.str(start), opts.weekly_hours ?? plan.weekly_hours, opts.target_date ?? null);
  });
  return plan;
}
