/**
 * GDPR: export of all personal data of a user, and full deletion (account, history,
 * VS Code environment and files).
 */
import type { Db } from '../db.js';
import { json } from '../db.js';
import { workspace } from './workspaceClient.js';
import { removePost } from '../routes/discussions.js';

export function exportUserData(db: Db, uid: number) {
  const u = db.get('SELECT id, email, name, role, status, status_reason, company, job_title, motivation, locale, consent_at, created_at, last_seen_at, cohort_id, settings FROM users WHERE id = ?', uid);
  if (!u) return null;
  const q = (sql: string) => db.all(sql, uid);
  return {
    exported_at: new Date().toISOString(),
    account: { ...u, settings: json.parse(u.settings, {}) },
    cohort: u.cohort_id ? db.get('SELECT name FROM cohorts WHERE id = ?', u.cohort_id)?.name ?? null : null,
    learning_sessions: q('SELECT plan_id, status, starting_point, weekly_hours, target_date, started_at FROM learning_sessions WHERE user_id = ?'),
    progress: q('SELECT item_type, item_id, status, started_at, completed_at FROM user_progress WHERE user_id = ?'),
    labs: q('SELECT lab_id, status, attempts, started_at, completed_at, hints_revealed FROM lab_sessions WHERE user_id = ?'),
    quiz_attempts: q('SELECT quiz_id, score_pct, correct, total, duration_s, submitted_at FROM quiz_attempts WHERE user_id = ?'),
    mock_exam_attempts: q('SELECT mock_exam_id, mode, score_pct, correct, passed, started_at, submitted_at, domain_scores FROM mock_attempts WHERE user_id = ?'),
    answers: q('SELECT source, question_id, given, is_correct, answered_at FROM answers WHERE user_id = ?'),
    error_notebook: q('SELECT question_id, occurrences, first_seen_at, last_seen_at, resolved_at, note FROM error_notebook WHERE user_id = ?'),
    flashcards: q('SELECT card_id, box, due_on, reviews, lapses, first_seen_at, last_reviewed_at FROM flashcards WHERE user_id = ?'),
    highlights: q('SELECT lesson_id, quote, color, note, created_at FROM highlights WHERE user_id = ?'),
    sql_practice: q('SELECT exercise_id, code, attempts, revealed, solved_at FROM sql_progress WHERE user_id = ?'),
    notes: q('SELECT ref_type, ref_id, body, updated_at FROM notes WHERE user_id = ?'),
    achievements: q('SELECT achievement_id, earned_at FROM user_achievements WHERE user_id = ?'),
    celebrations: q('SELECT key, created_at FROM celebrations WHERE user_id = ?'),
    training_feedback: q('SELECT plan_id, rating, comment, created_at, updated_at FROM training_feedback WHERE user_id = ?'),
    discussion_posts: q('SELECT id, target, parent_id, body, created_at, edited_at, hidden_at, deleted_at FROM discussion_posts WHERE user_id = ? ORDER BY id'),
    discussion_images: q('SELECT id, mime, bytes, created_at FROM discussion_images WHERE user_id = ?'),
    discussion_reports: q('SELECT post_id, reason, created_at FROM discussion_reports WHERE user_id = ?'),
    activity: q("SELECT kind, ref, label, seconds, created_at FROM activity WHERE user_id = ? ORDER BY id"),
    note: 'Files of your VS Code environment can be downloaded from the environment itself (right-click a folder → Download).',
  };
}

/** Deletes the account and everything attached to it. The VS Code environment is destroyed first. */
export async function deleteUserData(db: Db, uid: number) {
  const ws = db.get('SELECT id FROM workspaces WHERE user_id = ?', uid)?.id as string | undefined;
  let workspaceDeleted = !ws;
  if (ws) {
    try { await workspace.destroy(ws); workspaceDeleted = true; } catch { workspaceDeleted = false; }
  }
  // Discussion messages are erased; a question that others answered stays as "deleted" so their answers remain readable.
  for (const p of db.all('SELECT id FROM discussion_posts WHERE user_id = ? ORDER BY parent_id IS NULL, id', uid)) removePost(db, p.id);
  // Cascading foreign keys remove sessions, progress, attempts, notes, workspace row…
  db.run('DELETE FROM users WHERE id = ?', uid);
  // The audit trail keeps the fact that the action happened, not the person's email.
  db.run('UPDATE audit_log SET target_email = ? WHERE target_user_id = ?', `deleted user #${uid}`, uid);
  db.run('UPDATE audit_log SET actor_email = ? WHERE actor_id = ?', `deleted user #${uid}`, uid);
  return { workspace_deleted: workspaceDeleted };
}
