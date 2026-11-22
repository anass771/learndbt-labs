/**
 * "Today" page: the day's mission from the book's study plan (Chapter 0), the book's four conditions to book the
 * exam, the streak and the mastery of every exam objective.
 */
import { Db, json } from '../db.js';
import type { ModuleState } from './analytics.js';
import { nextStep } from './analytics.js';
import { DECKS, flashcardSession, traps } from './practice.js';
import { sqlPractice } from './sql.js';
import { makeP, makeT, type Lang } from '../i18n.js';

const DAY = 86_400_000;

export function todayView(db: Db, uid: number, session: { started_at: string; weekly_hours: number; target_date: string | null }, states: ModuleState[], lang: Lang = 'en') {
  // Week of the plan: the book's plan has 14 weeks at ~2 h a day (12 h a week); other paces stretch or compress it.
  const days = Math.max(0, Math.floor((Date.now() - Date.parse(session.started_at.replace(' ', 'T') + 'Z')) / DAY));
  const weeks = Math.max(8, Math.min(26, Math.round((14 * 12) / Math.max(3, session.weekly_hours || 6))));
  const week = Math.min(weeks, Math.floor(days / 7) + 1);
  const minutesToday = Math.round(((session.weekly_hours || 6) * 60) / 6);

  const mission = missionOfTheDay(db, uid, states, minutesToday, lang);

  // The book's four conditions to book the exam (Chapter 0).
  // dbt chapters only: the SQL Bootcamp quizzes (modules sb…) prepare the course, not the dbt exam.
  const quizzes = states.filter((s) => s.quiz && !/^sb/.test(s.id));
  const quiz80 = quizzes.filter((s) => (s.quiz?.best ?? 0) >= 80).length;
  const capstone = db.get(
    `SELECT l.data, s.step_state FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ? WHERE l.is_capstone = 1 LIMIT 1`, uid);
  const capSteps = capstone ? json.parse<{ steps: unknown[] }>(capstone.data, { steps: [] }).steps.length : 0;
  const capDone = capstone ? Object.values(json.parse<Record<string, { status?: string }>>(capstone.step_state ?? '{}', {})).filter((x) => x.status === 'passed' || x.status === 'completed').length : 0;
  const mocks80 = Number(db.get(
    `SELECT count(DISTINCT m.mock_exam_id) n FROM mock_attempts m JOIN mock_exams e ON e.id = m.mock_exam_id
     WHERE m.user_id = ? AND m.mode = 'exam' AND m.score_pct >= 80 AND e.question_ids IS NOT NULL`, uid)?.n ?? 0);
  const notebook = db.get('SELECT count(*) n, sum(resolved_at IS NULL) open FROM error_notebook WHERE user_id = ?', uid);
  const T = makeT(lang); const P = makeP(lang, T);
  const conditions = [
    { label: T('Every chapter quiz at 80% or more'), value: T('{0} of {1}', quiz80, quizzes.length), done: quizzes.length > 0 && quiz80 === quizzes.length, link: '/app/plan' },
    { label: T('Capstone builds without errors'), value: T('{0} of {1}', capDone, capSteps), done: capSteps > 0 && capDone >= capSteps, link: '/app/labs' },
    { label: T('Two timed mocks at 80% or more'), value: T('{0} of {1}', Math.min(mocks80, 2), 2), done: mocks80 >= 2, link: '/app/mock-exams' },
    { label: T('Error Notebook re-read'), value: P(Number(notebook?.n ?? 0), '{0} entry', '{0} entries'), done: Number(notebook?.n ?? 0) > 0 && Number(notebook?.open ?? 0) === 0, link: '/app/errors' },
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
    return { id: r.id as string, pct, level: pct === null ? 'none' : pct >= 80 ? 'mastered' : 'learning', answered: Number(r.answered), correct: Number(r.correct ?? 0) };
  });
  // The weakest objective: the lowest score among those with enough answers to mean something.
  const weakest = [...objectives].filter((o) => o.pct !== null && o.pct < 80 && o.answered >= 3).sort((a, b) => a.pct! - b.pct! || b.answered - a.answered)[0]?.id ?? null;

  return {
    week, weeks, minutes_today: minutesToday, continue: nextStep(db, uid, states),
    mission, minutes_planned: mission.reduce((a, m) => a + m.minutes, 0), minutes_left: mission.filter((m) => !m.done).reduce((a, m) => a + m.minutes, 0),
    conditions, streak, last7, objectives, weakest,
    exam_in_days: session.target_date ? Math.ceil((Date.parse(session.target_date) - Date.now()) / DAY) : null,
  };
}

// ── Today's mission ────────────────────────────────────────────────
/** What is stored for the day: no text, so that the mission is written in the language of each request. */
interface MissionItem { type: 'review' | 'flashcards' | 'lesson' | 'sql' | 'lab' | 'quiz'; ref?: string; module?: string; n?: number; minutes: number; link: string; title?: string; detail?: string; badge?: string; done?: boolean }
interface MissionText { title: string; detail: string; badge?: string }

/** What to do today: review first (missed questions, flashcards), then the next lessons with their SQL practice, the lab, the quiz. */
function buildMission(db: Db, uid: number, states: ModuleState[], minutesToday: number): MissionItem[] {
  const mission: MissionItem[] = [];
  const due = Number(db.get('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL', uid)?.n ?? 0);
  if (due) mission.push({ type: 'review', n: Math.min(due, 6), minutes: Math.min(due, 6) * 2, link: '/app/errors' });
  const cards = flashcardSession(db, uid, DECKS).counts.due;
  if (cards) mission.push({ type: 'flashcards', n: cards, minutes: Math.max(3, Math.round(cards * 0.4)), link: '/app/practice' });
  const current = states.find((s) => s.status === 'in_progress') ?? states.find((s) => s.status !== 'completed');
  if (current) {
    // SQL practice of a lesson: its exercises that are not solved yet.
    const { groups, exercises } = sqlPractice();
    const solved = new Set(db.all('SELECT exercise_id FROM sql_progress WHERE user_id = ? AND solved_at IS NOT NULL', uid).map((r) => r.exercise_id as string));
    const sqlFor = (lessonId: string): MissionItem | null => {
      const g = groups.find((x) => x.lesson === lessonId);
      const left = g ? exercises.filter((e) => e.group === g.id && !solved.has(e.id)).length : 0;
      return g && left ? { type: 'sql', ref: g.id, module: lessonId, n: left, minutes: left * 5, link: `/app/lessons/${lessonId}?practice=1` } : null;
    };
    const all = db.all(
      `SELECT l.id, l.title, l.minutes, coalesce(p.status, '') status FROM lessons l
       LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ? WHERE l.module_id = ? ORDER BY l.ord`, uid, current.id);
    // Practice left behind in a lesson already read comes first.
    const behind = all.filter((l) => l.status === 'completed').map((l) => sqlFor(l.id)).find(Boolean);
    if (behind) mission.push(behind);
    for (const l of all.filter((x) => x.status !== 'completed').slice(0, 3)) {
      mission.push({ type: 'lesson', ref: l.id, module: current.id, minutes: l.minutes, link: `/app/lessons/${l.id}` });
      const sql = sqlFor(l.id);
      if (sql) mission.push(sql);
    }
    const lab = db.get(
      `SELECT l.id, l.title, l.minutes FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
       WHERE l.module_id = ? AND (s.status IS NULL OR s.status <> 'completed') ORDER BY l.ord LIMIT 1`, uid, current.id);
    if (lab) mission.push({ type: 'lab', ref: lab.id, module: current.id, minutes: lab.minutes, link: `/app/labs/${lab.id}` });
    if (current.quiz && !current.quiz.passed) {
      const n = Number(db.get('SELECT count(*) n FROM questions WHERE quiz_id = ?', current.quiz.id)?.n ?? 0);
      mission.push({ type: 'quiz', ref: current.quiz.id, module: current.id, n, minutes: Math.max(10, Math.round(n * 1.2)), link: `/app/quiz/${current.quiz.id}` });
    }
  }
  // Keep the mission within today's study time (the first item always stays).
  let total = 0;
  return mission.filter((m, i) => { total += m.minutes; return i === 0 || total <= minutesToday + 15; });
}

/** The texts of an item, in the language of the request. (Missions stored before the texts were left out keep theirs.) */
function describe(db: Db, m: MissionItem, lang: Lang): MissionText {
  if (m.title) return { title: m.title, detail: m.detail ?? '', badge: m.badge };
  const T = makeT(lang); const P = makeP(lang, T);
  const moduleTitle = () => String(db.get('SELECT title FROM modules WHERE id = ?', m.module ?? '')?.title ?? '');
  switch (m.type) {
    case 'review': return { title: T('Spaced review'), badge: P(m.n ?? 0, '{0} question', '{0} questions'), detail: T('Retry the questions you missed: the Error Notebook keeps them until you get them right.') };
    case 'flashcards': return { title: T('Flashcards'), badge: P(m.n ?? 0, '{0} card due', '{0} cards due'), detail: T('The exam traps and terms you are due to see again today.') };
    case 'sql': {
      const g = sqlPractice().groups.find((x) => x.id === m.ref);
      return { title: m.ref === 'synthesis' ? T('Synthesis labs') : T('Practice lab {0}', (g as { label?: string } | undefined)?.label ?? g?.id ?? m.ref ?? ''), badge: P(m.n ?? 0, '{0} SQL exercise', '{0} SQL exercises'), detail: T('Write the queries of the lesson: they run in your browser and are checked.') };
    }
    case 'lesson': return { title: T('Read {0}', String(db.get('SELECT title FROM lessons WHERE id = ?', m.ref ?? '')?.title ?? '')), detail: moduleTitle() };
    case 'lab': return { title: T('Lab: {0}', String(db.get('SELECT title FROM labs WHERE id = ?', m.ref ?? '')?.title ?? '')), badge: T('auto-checked'), detail: T('Your results are checked against the book.') };
    default: return { title: T('Check yourself — {0}', moduleTitle()), badge: T('{0} questions', m.n ?? 0), detail: T('Wrong answers go to your Error Notebook.') };
  }
}

/** Is this item of the mission done? Read from the learner's real progress, never stored. */
function missionDone(db: Db, uid: number, m: MissionItem): boolean {
  const n = (sql: string, ...args: (string | number)[]) => Number(db.get(sql, ...args)?.n ?? 0);
  switch (m.type) {
    case 'lesson': return n("SELECT count(*) n FROM user_progress WHERE user_id = ? AND item_type = 'lesson' AND item_id = ? AND status = 'completed'", uid, m.ref ?? '') > 0;
    case 'lab': return n("SELECT count(*) n FROM lab_sessions WHERE user_id = ? AND lab_id = ? AND status = 'completed'", uid, m.ref ?? '') > 0;
    case 'quiz': return n("SELECT count(*) n FROM quiz_attempts WHERE user_id = ? AND quiz_id = ? AND (passed = 1 OR date(submitted_at) = date('now'))", uid, m.ref ?? '') > 0;
    case 'sql': {
      const ids = sqlPractice().exercises.filter((e) => e.group === m.ref).map((e) => e.id);
      return ids.length > 0 && n(`SELECT count(*) n FROM sql_progress WHERE user_id = ? AND solved_at IS NOT NULL AND exercise_id IN (${ids.map(() => '?').join(',')})`, uid, ...ids) >= ids.length;
    }
    case 'flashcards': return n("SELECT count(*) n FROM flashcards WHERE user_id = ? AND date(last_reviewed_at) = date('now')", uid) > 0 && flashcardSession(db, uid, DECKS).counts.due === 0;
    case 'review': {
      const open = n('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL', uid);
      const today = n("SELECT count(*) n FROM error_notebook WHERE user_id = ? AND date(resolved_at) = date('now')", uid);
      return open === 0 || today >= Math.min(3, m.n ?? parseInt(m.badge ?? '1', 10) ?? 1);
    }
    default: return false;
  }
}

/** The mission is decided on the first visit of the day and kept: what the learner finishes stays on the list, ticked. */
export function missionOfTheDay(db: Db, uid: number, states: ModuleState[], minutesToday: number, lang: Lang = 'en') {
  const day = new Date().toISOString().slice(0, 10);
  const row = db.get('SELECT items FROM daily_missions WHERE user_id = ? AND day = ?', uid, day);
  let items = row ? json.parse<MissionItem[]>(row.items, []) : [];
  if (!items.length) {
    items = buildMission(db, uid, states, minutesToday);
    if (items.length) {
      db.run('INSERT INTO daily_missions (user_id, day, items) VALUES (?,?,?) ON CONFLICT (user_id, day) DO UPDATE SET items = excluded.items', uid, day, json.str(items));
      db.run("DELETE FROM daily_missions WHERE user_id = ? AND day < date('now', '-30 days')", uid);
    }
  }
  return items.map((m) => { const { n, module, ...rest } = m; return { ...rest, ...describe(db, m, lang), done: missionDone(db, uid, m) }; });
}

/** One exam objective for the learner: score, what to re-read, the traps on the topic. */
export function objectiveView(db: Db, uid: number, id: string) {
  const o = db.get('SELECT o.id, o.text, d.name domain FROM cert_objectives o JOIN cert_domains d ON d.id = o.domain_id WHERE o.id = ?', id);
  if (!o) return null;
  const s = db.get(
    `SELECT count(DISTINCT qo.question_id) questions, count(a.question_id) answered, coalesce(sum(a.is_correct), 0) correct FROM question_objectives qo
     LEFT JOIN answers a ON a.question_id = qo.question_id AND a.user_id = ?
       AND a.id = (SELECT max(id) FROM answers b WHERE b.user_id = a.user_id AND b.question_id = a.question_id)
     WHERE qo.objective_id = ?`, uid, id)!;
  const notebook = Number(db.get(
    `SELECT count(*) n FROM error_notebook e JOIN question_objectives qo ON qo.question_id = e.question_id
     WHERE e.user_id = ? AND e.resolved_at IS NULL AND qo.objective_id = ?`, uid, id)?.n ?? 0);
  const modules = db.all('SELECT m.id, m.title FROM module_objectives mo JOIN modules m ON m.id = mo.module_id WHERE mo.objective_id = ? ORDER BY m.phase, m.ord', id);
  const ids = new Set(modules.map((m) => m.id as string));
  const answered = Number(s.answered);
  return {
    id: o.id as string, text: o.text as string, domain: o.domain as string,
    questions: Number(s.questions), answered, correct: Number(s.correct), pct: answered ? Math.round((Number(s.correct) / answered) * 100) : null,
    notebook, modules, traps: traps().traps.filter((t) => t.kind === 'top' && ids.has(t.module)).length,
  };
}
