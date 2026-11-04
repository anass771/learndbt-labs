import { Db, json } from '../db.js';

/** Evaluates achievement rules and awards newly earned ones. Returns the new achievement ids. */
export function evaluateAchievements(db: Db, userId: number): string[] {
  const owned = new Set(db.all('SELECT achievement_id FROM user_achievements WHERE user_id = ?', userId).map((r) => r.achievement_id));
  const earned: string[] = [];
  const count = (sql: string, ...p: any[]) => Number(db.get(sql, ...p)?.n ?? 0);
  for (const a of db.all('SELECT * FROM achievements')) {
    if (owned.has(a.id)) continue;
    const rule = json.parse<any>(a.rule, {});
    let ok = false;
    switch (rule.type) {
      case 'lessons_completed':
        ok = count("SELECT count(*) n FROM user_progress WHERE user_id = ? AND item_type = 'lesson' AND status = 'completed'", userId) >= rule.min; break;
      case 'labs_completed':
        ok = count("SELECT count(*) n FROM lab_sessions WHERE user_id = ? AND status = 'completed'", userId) >= rule.min; break;
      case 'quiz_perfect':
        ok = count('SELECT count(*) n FROM quiz_attempts WHERE user_id = ? AND score_pct = 100', userId) >= rule.min; break;
      case 'mock_passed':
        ok = count("SELECT count(*) n FROM mock_attempts WHERE user_id = ? AND mode = 'exam' AND passed = 1", userId) >= rule.min; break;
      case 'active_days':
        ok = count('SELECT count(DISTINCT date(created_at)) n FROM activity WHERE user_id = ?', userId) >= rule.min; break;
      case 'phase_completed': {
        const lessonsLeft = count(
          `SELECT count(*) n FROM lessons l JOIN modules m ON m.id = l.module_id
           LEFT JOIN user_progress p ON p.item_type='lesson' AND p.item_id = l.id AND p.user_id = ?
           WHERE m.phase = ? AND (p.status IS NULL OR p.status <> 'completed')`, userId, rule.phase);
        const labsLeft = count(
          `SELECT count(*) n FROM labs l JOIN modules m ON m.id = l.module_id
           LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
           WHERE m.phase = ? AND (s.status IS NULL OR s.status <> 'completed')`, userId, rule.phase);
        ok = lessonsLeft === 0 && labsLeft === 0; break;
      }
    }
    if (ok) {
      db.run('INSERT OR IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?,?)', userId, a.id);
      earned.push(a.id);
    }
  }
  return earned;
}
