import type { Db } from '../db.js';
import { json } from '../db.js';

/** Courses outside the dbt book that a learner can add to any plan. */
export const OPTIONAL_TRACKS = ['sql-bootcamp'];
export const SQL_TRACK = 'sql-bootcamp';

/** True when the module list contains the SQL Bootcamp (the learner chose "dbt + SQL Bootcamp"). */
export function hasSqlTrack(db: Db, moduleIds: string[]): boolean {
  const sql = new Set(trackModules(db, SQL_TRACK));
  return moduleIds.some((id) => sql.has(id));
}

/** The tracks to add: `sql` (true / false) wins; else an explicit `tracks` list; else none. */
export function chosenTracks(opts: { sql?: boolean; tracks?: string[] }): string[] {
  if (typeof opts.sql === 'boolean') return opts.sql ? [SQL_TRACK] : [];
  return Array.isArray(opts.tracks) ? opts.tracks : [];
}

/** Published module ids of a track (for example `sql-bootcamp`), in course order. */
export function trackModules(db: Db, track: string): string[] {
  return db.all("SELECT id, data FROM modules WHERE status = 'published' ORDER BY ord")
    .filter((m) => json.parse<any>(m.data, {}).track === track).map((m) => m.id as string);
}

/**
 * Puts the modules of the added courses (SQL Bootcamp) right after "Start here" (or first), in course order:
 * SQL comes before dbt. The dbt chapters keep the plan's order.
 */
function placeTracks(db: Db, ids: string[]): string[] {
  const tracked = new Set(OPTIONAL_TRACKS.flatMap((t) => trackModules(db, t)));
  const extra = [...tracked].filter((id) => ids.includes(id));
  const book = ids.filter((id) => !tracked.has(id));
  if (!extra.length || !book.length) return ids;
  const at = book[0] === 'c00-start-here' ? 1 : 0;
  return [...book.slice(0, at), ...extra, ...book.slice(at)];
}

/**
 * Resolves the module list of a plan (custom plans need an explicit module list).
 * `tracks` adds whole courses outside the dbt book (for example `['sql-bootcamp']`) to the plan.
 */
export function planModules(db: Db, planId: string, customModules: string[] = [], tracks: string[] = []) {
  const plan = db.get('SELECT * FROM training_plans WHERE id = ?', planId);
  if (!plan) throw new Error('Unknown training plan');
  let ids: string[];
  if (plan.is_custom) {
    const valid = new Set(db.all("SELECT id FROM modules WHERE status = 'published'").map((r) => r.id));
    const order = new Map(db.all('SELECT id, ord FROM modules').map((r) => [r.id, r.ord]));
    ids = [...new Set(customModules)].filter((id) => valid.has(id)).sort((a, b) => order.get(a)! - order.get(b)!);
  } else {
    ids = db.all('SELECT module_id FROM plan_modules WHERE plan_id = ? ORDER BY ord', plan.id).map((r) => r.module_id as string);
  }
  for (const t of tracks.filter((t) => OPTIONAL_TRACKS.includes(t))) ids = [...new Set([...ids, ...trackModules(db, t)])];
  if (!ids.length) throw new Error('Pick at least one module for a custom plan');
  return { plan, moduleIds: placeTracks(db, ids) };
}

/** Archives the current learning session (history is kept) and starts a new one on `planId`. */
export function startLearningSession(db: Db, uid: number, planId: string, opts: {
  module_ids?: string[]; tracks?: string[]; sql?: boolean; level?: string; known_skills?: string[]; goal?: string; weekly_hours?: number | null; target_date?: string | null;
} = {}) {
  const previous = db.get("SELECT starting_point, module_ids FROM learning_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1", uid);
  // Not told: keep the learner's current choice (an administrator changing the plan does not remove or add the SQL Bootcamp).
  const wantsSql = typeof opts.sql === 'boolean' || opts.tracks ? chosenTracks(opts) : (previous && hasSqlTrack(db, json.parse<string[]>(previous.module_ids, [])) ? [SQL_TRACK] : []);
  const { plan, moduleIds } = planModules(db, planId, opts.module_ids, wantsSql);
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
