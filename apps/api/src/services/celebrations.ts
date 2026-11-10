/**
 * Congratulations shown on the page (fireworks) when a learner finishes something:
 * a lesson, a lab, a quiz, a module, a phase of the plan, the whole plan, or passes a mock exam.
 * Each milestone is celebrated only once; the most important one comes first.
 */
import type { Db } from '../db.js';
import { json } from '../db.js';
import { activeSession, moduleStates, PHASES } from './analytics.js';

export type CelebrationKind = 'lesson' | 'lab' | 'capstone' | 'quiz' | 'mock' | 'module' | 'phase' | 'plan';
export interface Celebration { kind: CelebrationKind; level: 1 | 2 | 3; title: string; stats: Record<string, string | number | boolean | null> }

const LEVEL: Record<CelebrationKind, 1 | 2 | 3> = { lesson: 1, quiz: 2, lab: 2, module: 2, capstone: 3, mock: 3, phase: 3, plan: 3 };

type Trigger =
  | { type: 'lesson'; id: string }
  | { type: 'lab'; id: string }
  | { type: 'quiz'; attemptId: number }
  | { type: 'mock'; attemptId: number };

export function celebrate(db: Db, uid: number, trigger: Trigger): Celebration[] {
  const out: Celebration[] = [];
  const claim = (key: string) => Number(db.run('INSERT OR IGNORE INTO celebrations (user_id, key) VALUES (?,?)', uid, key).changes) === 1;
  const add = (kind: CelebrationKind, title: string, stats: Celebration['stats']) => out.push({ kind, level: LEVEL[kind], title, stats });
  let moduleId: string | null = null;

  if (trigger.type === 'lesson') {
    const l = db.get("SELECT l.id, l.title, l.module_id FROM lessons l JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ? AND p.status = 'completed' WHERE l.id = ?", uid, trigger.id);
    if (!l) return [];
    moduleId = l.module_id;
    if (claim(`lesson:${l.id}`)) {
      const c = db.get(`SELECT count(*) total, sum(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) done FROM lessons x
                        LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = x.id AND p.user_id = ? WHERE x.module_id = ?`, uid, l.module_id);
      add('lesson', l.title, { done: Number(c.done ?? 0), total: Number(c.total) });
    }
  } else if (trigger.type === 'lab') {
    const s = db.get("SELECT s.*, l.title, l.module_id, l.is_capstone, l.data FROM lab_sessions s JOIN labs l ON l.id = s.lab_id WHERE s.user_id = ? AND s.lab_id = ? AND s.status = 'completed'", uid, trigger.id);
    if (!s) return [];
    moduleId = s.module_id;
    if (claim(`lab:${trigger.id}`)) {
      const steps = json.parse<{ steps: unknown[] }>(s.data, { steps: [] }).steps.length;
      const hints = Object.values(json.parse<Record<string, number>>(s.hints_revealed, {})).reduce((a, n) => a + n, 0);
      const minutes = s.completed_at ? Math.max(1, Math.round((Date.parse(s.completed_at.replace(' ', 'T') + 'Z') - Date.parse(s.started_at.replace(' ', 'T') + 'Z')) / 60000)) : null;
      add(s.is_capstone ? 'capstone' : 'lab', s.title, { steps, hints, attempts: s.attempts, first_try: s.attempts <= steps, minutes });
    }
  } else if (trigger.type === 'quiz') {
    const a = db.get('SELECT a.*, q.title, q.pass_score FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE a.id = ? AND a.user_id = ?', trigger.attemptId, uid);
    if (!a || !a.passed) return [];
    moduleId = a.module_id;
    if (claim(`quiz:${a.quiz_id}`)) {
      const tries = Number(db.get('SELECT count(*) n FROM quiz_attempts WHERE user_id = ? AND quiz_id = ?', uid, a.quiz_id)?.n ?? 1);
      add('quiz', a.title, { score: a.score_pct, pass_score: a.pass_score, first_try: tries === 1, perfect: a.score_pct === 100 });
    }
  } else if (trigger.type === 'mock') {
    const a = db.get('SELECT a.*, m.title FROM mock_attempts a JOIN mock_exams m ON m.id = a.mock_exam_id WHERE a.id = ? AND a.user_id = ?', trigger.attemptId, uid);
    if (a?.passed && claim(`mock:${a.mock_exam_id}`)) add('mock', a.title, { score: a.score_pct, pass_score: a.pass_score });
    return out;
  }

  // Bigger milestones reached by this completion: the module, its phase, the whole plan.
  const session = activeSession(db, uid);
  if (moduleId) {
    const states = moduleStates(db, uid, session?.module_ids.includes(moduleId) ? session.module_ids : [moduleId]);
    const mod = states.find((m) => m.id === moduleId);
    if (mod && mod.status === 'completed' && claim(`module:${mod.id}`)) {
      add('module', mod.title, { lessons: mod.lessons.total, labs: mod.labs.total, quiz: mod.quiz?.best ?? null });
    }
    if (mod && session?.module_ids.includes(moduleId)) {
      const phaseMods = states.filter((m) => m.phase === mod.phase);
      if (phaseMods.every((m) => m.status === 'completed') && claim(`phase:${session.plan_id}:${mod.phase}`)) {
        const p = PHASES.find((x) => x.phase === mod.phase);
        add('phase', p?.title ?? `Phase ${mod.phase}`, { phase: mod.phase, modules: phaseMods.length });
      }
      if (states.length && states.every((m) => m.status === 'completed') && claim(`plan:${session.id}`)) {
        add('plan', session.plan_name, { modules: states.length });
      }
    }
  }
  return out.sort((a, b) => b.level - a.level);
}
