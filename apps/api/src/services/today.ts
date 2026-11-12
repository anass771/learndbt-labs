/**
 * "Today" page: the day's mission from the book's study plan (Chapter 0), the book's four conditions to book the
 * exam, the streak and the mastery of every exam objective.
 */
import { Db, json } from '../db.js';
import type { ModuleState } from './analytics.js';
import { nextStep } from './analytics.js';

const DAY = 86_400_000;

export function todayView(db: Db, uid: number, session: { started_at: string; weekly_hours: number; target_date: string | null }, states: ModuleState[]) {
  // Week of the plan: the book's plan has 14 weeks at ~2 h a day (12 h a week); other paces stretch or compress it.
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(session.started_at.replace(' ', 'T') + 'Z')) / DAY));
  const weeks = Math.max(8, Math.min(26, Math.round((14 * 12) / Math.max(3, session.weekly_hours || 6))));
  const week = Math.min(weeks, Math.floor(days / 7) + 1);
  const minutesToday = Math.round(((session.weekly_hours || 6) * 60) / 6);

  // Mission: review mistakes first (spaced review), then the next lessons, the lab, the quiz.
  const mission: { type: string; title: string; detail: string; minutes: number; link: string; done?: boolean; badge?: string }[] = [];
  const due = Number(db.get('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL', uid)?.n ?? 0);
  if (due) mission.push({ type: 'review', title: 'Spaced review', badge: `${Math.min(due, 6)} card${due > 1 ? 's' : ''}`, detail: 'Retry the questions you missed: the Error Notebook keeps them until you get them right.', minutes: Math.min(due, 6) * 2, link: '/app/errors' });
  const current = states.find((s) => s.status === 'in_progress') ?? states.find((s) => s.status !== 'completed');
  if (current) {
    const lessons = db.all(
      `SELECT l.id, l.title, l.minutes FROM lessons l
       LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ?
       WHERE l.module_id = ? AND (p.status IS NULL OR p.status <> 'completed') ORDER BY l.ord LIMIT 3`, uid, current.id);
    for (const l of lessons) mission.push({ type: 'lesson', title: `Read ${l.title}`, detail: current.title, minutes: l.minutes, link: `/app/lessons/${l.id}` });
    const lab = db.get(
      `SELECT l.id, l.title, l.minutes FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
       WHERE l.module_id = ? AND (s.status IS NULL OR s.status <> 'completed') ORDER BY l.ord LIMIT 1`, uid, current.id);
    if (lab) mission.push({ type: 'lab', title: `Lab: ${lab.title}`, badge: 'auto-checked', detail: 'Your results are checked against the book.', minutes: lab.minutes, link: `/app/labs/${lab.id}` });
    if (current.quiz && !current.quiz.passed) {
      const n = Number(db.get('SELECT count(*) n FROM questions WHERE quiz_id = ?', current.quiz.id)?.n ?? 0);
      mission.push({ type: 'quiz', title: `Check yourself — ${current.title}`, badge: `${n} questions`, detail: 'Wrong answers go to your Error Notebook.', minutes: Math.max(10, Math.round(n * 1.2)), link: `/app/quiz/${current.quiz.id}` });
    }
  }
  // Keep the mission within today's study time (the first item always stays).
  let total = 0;
  const plan = mission.filter((m, i) => { total += m.minutes; return i === 0 || total <= minutesToday + 15; });

  // The book's four conditions to book the exam (Chapter 0).
  const quizzes = states.filter((s) => s.quiz);
  const quiz80 = quizzes.filter((s) => (s.quiz?.best ?? 0) >= 80).length;
  const capstone = db.get(
    `SELECT l.data, s.step_state FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ? WHERE l.is_capstone = 1 LIMIT 1`, uid);
  const capSteps = capstone ? json.parse<{ steps: unknown[] }>(capstone.data, { steps: [] }).steps.length : 0;
  const capDone = capstone ? Object.values(json.parse<Record<string, { status?: string }>>(capstone.step_state ?? '{}', {})).filter((x) => x.status === 'passed' || x.status === 'completed').length : 0;
  const mocks80 = Number(db.get(
    `SELECT count(DISTINCT m.mock_exam_id) n FROM mock_attempts m JOIN mock_exams e ON e.id = m.mock_exam_id
     WHERE m.user_id = ? AND m.mode = 'exam' AND m.score_pct >= 80 AND e.question_ids IS NOT NULL`, uid)?.n ?? 0);
  const notebook = db.get('SELECT count(*) n, sum(resolved_at IS NULL) open FROM error_notebook WHERE user_id = ?', uid);
  const conditions = [
    { label: 'Every chapter quiz at 80% or more', value: `${quiz80} of ${quizzes.length}`, done: quizzes.length > 0 && quiz80 === quizzes.length, link: '/app/plan' },
    { label: 'Capstone builds without errors', value: `${capDone} of ${capSteps}`, done: capSteps > 0 && capDone >= capSteps, link: '/app/labs' },
    { label: 'Two timed mocks at 80% or more', value: `${Math.min(mocks80, 2)} of 2`, done: mocks80 >= 2, link: '/app/mock-exams' },
    { label: 'Error Notebook re-read', value: `${Number(notebook?.n ?? 0)} entr${Number(notebook?.n ?? 0) === 1 ? 'y' : 'ies'}`, done: Number(notebook?.n ?? 0) > 0 && Number(notebook?.open ?? 0) === 0, link: '/app/errors' },
  ];

  // Streak over the last 7 days, and the current run of consecutive days.
  const active = new Set(db.all(`SELECT DISTINCT date(created_at) d FROM activity WHERE user_id = ? AND created_at >= datetime('now', '-60 days')`, uid).map((r) => r.d as string));
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  const last7 = Array.from({ length: 7 }, (_, i) => { const t = Date.now() - (6 - i) * DAY; return { day: iso(t), active: active.has(iso(t)), today: i === 6 }; });
  let streak = 0;
  for (let t = Date.now() - (active.has(iso(Date.now())) ? 0 : DAY); active.has(iso(t)); t -= DAY) streak++;

  // Mastery per objective: share of correct latest answers on its questions.
  const rows = db.all(
    `SELECT o.id, o.domain_id, count(a.question_id) answered, sum(a.is_correct) correct FROM cert_objectives o
     LEFT JOIN question_objectives qo ON qo.objective_id = o.id
     LEFT JOIN answers a ON a.question_id = qo.question_id AND a.user_id = ?
       AND a.id = (SELECT max(id) FROM answers b WHERE b.user_id = a.user_id AND b.question_id = a.question_id)
     GROUP BY o.id ORDER BY (SELECT ord FROM cert_domains d WHERE d.id = o.domain_id), o.ord`, uid);
  const objectives = rows.map((r) => {
    const pct = r.answered ? Math.round((Number(r.correct) / Number(r.answered)) * 100) : null;
    return { id: r.id as string, pct, level: pct === null ? 'none' : pct >= 80 ? 'mastered' : 'learning' };
  });

  return {
    week, weeks, minutes_today: minutesToday, continue: nextStep(db, uid, states),
    mission: plan, minutes_planned: plan.reduce((a, m) => a + m.minutes, 0),
    conditions, streak, last7, objectives,
    exam_in_days: session.target_date ? Math.ceil((Date.parse(session.target_date) - Date.now()) / DAY) : null,
  };
}
