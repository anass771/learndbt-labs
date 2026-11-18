/**
 * Learning analytics: module status, trajectory, skills mastery, certification
 * readiness and recommendations. Everything is computed from raw user events
 * (progress rows, answers, attempts, activity) so the formulas can evolve
 * without migrating data.
 */
import { hasSqlTrack } from './sessions.js';
import { Db, json } from '../db.js';
import { makeP, makeT, type Lang } from '../i18n.js';

export type ItemStatus = 'completed' | 'in_progress' | 'available' | 'locked';

export interface ModuleState {
  id: string; phase: number; ord: number; title: string; summary: string; level: string; minutes: number;
  is_capstone: boolean;
  lessons: { total: number; completed: number };
  labs: { total: number; completed: number };
  quiz: null | { id: string; best: number | null; passed: boolean; attempts: number; pass_score: number };
  pct: number;
  status: ItemStatus;
  prerequisites: string[];
  skills: string[];
}

/** The book's parts (dbt-bible): every module (= one chapter) belongs to one part. */
export const PHASES = [
  { phase: 0, code: '0', title: 'Start here', description: 'The exam, the study plan and how to use this course.' },
  { phase: 1, code: 'I', title: 'Foundations refresh', description: 'The data world, the command line, Git, SQL, YAML, Jinja and Python.' },
  { phase: 2, code: 'II', title: 'Building with dbt', description: 'Projects, models, sources, materializations, configuration, macros, snapshots, incremental and commands.' },
  { phase: 3, code: 'III', title: 'Governance', description: 'Contracts, constraints, versions, access and groups.' },
  { phase: 4, code: 'IV', title: 'Testing', description: 'Data tests and unit tests.' },
  { phase: 5, code: 'V', title: 'Documentation and external dependencies', description: 'Docs, source freshness and exposures.' },
  { phase: 6, code: 'VI', title: 'Debugging and pipelines', description: 'Reading errors, fixing bugs, failure points and dbt clone.' },
  { phase: 7, code: 'VII', title: 'State, CI and deployment', description: 'State, defer, retry, environments and CI.' },
  { phase: 8, code: 'VIII', title: 'Capstone project', description: 'ShopFlow: a complete project from raw data to production.' },
  { phase: 9, code: 'IX', title: 'Exam mastery', description: 'Exam strategy and the three mock exams.' },
  // The SQL Bootcamp track (reference/sql-bootcamp): its own parts, outside the dbt course.
  { phase: 10, code: 'SQL 1', title: 'SQL Bootcamp · Beginner', description: 'Introduction, installation, SELECT, DDL and DML.' },
  { phase: 11, code: 'SQL 2', title: 'SQL Bootcamp · Intermediate', description: 'Filters, joins, set operators, functions, NULL, CASE, aggregates and window functions.' },
  { phase: 12, code: 'SQL 3', title: 'SQL Bootcamp · Advanced', description: 'Subqueries, CTEs, views, procedures, triggers, indexes, partitions and performance.' },
  { phase: 13, code: 'SQL P', title: 'SQL Bootcamp · Projects', description: 'Data warehouse (Bronze, Silver, Gold), exploratory analysis and advanced analytics.' },
];

/** Journey badges group the book's parts: I, II, III–VII, VIII–IX. */
export const PHASE_GROUPS: Record<number, number[]> = { 1: [1], 2: [2], 3: [3, 4, 5, 6, 7], 4: [8, 9] };

export function activeSession(db: Db, userId: number) {
  const s = db.get(
    `SELECT ls.*, tp.name AS plan_name, tp.certification AS plan_certification, tp.weekly_hours AS plan_weekly_hours
     FROM learning_sessions ls JOIN training_plans tp ON tp.id = ls.plan_id
     WHERE ls.user_id = ? AND ls.status = 'active' ORDER BY ls.id DESC LIMIT 1`, userId);
  if (!s) return undefined;
  const module_ids = json.parse<string[]>(s.module_ids, []);
  return { ...s, module_ids, starting_point: json.parse(s.starting_point, {}), with_sql: hasSqlTrack(db, module_ids) };
}

export function moduleStates(db: Db, userId: number, moduleIds: string[]): ModuleState[] {
  if (!moduleIds.length) return [];
  const ph = moduleIds.map(() => '?').join(',');
  const mods = db.all(`SELECT * FROM modules WHERE id IN (${ph}) AND status = 'published'`, ...moduleIds);
  const lessonCounts = new Map(db.all(
    `SELECT l.module_id, count(*) total, sum(CASE WHEN p.status = 'completed' THEN 1 ELSE 0 END) done
     FROM lessons l LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ?
     WHERE l.module_id IN (${ph}) GROUP BY 1`, userId, ...moduleIds).map((r) => [r.module_id, r]));
  const labCounts = new Map(db.all(
    `SELECT l.module_id, count(*) total, sum(CASE WHEN s.status = 'completed' THEN 1 ELSE 0 END) done,
            sum(CASE WHEN s.id IS NOT NULL THEN 1 ELSE 0 END) started
     FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
     WHERE l.module_id IN (${ph}) GROUP BY 1`, userId, ...moduleIds).map((r) => [r.module_id, r]));
  const quizzes = new Map(db.all(
    `SELECT q.module_id, q.id, q.pass_score, max(a.score_pct) best, count(a.id) attempts, max(a.passed) passed
     FROM quizzes q LEFT JOIN quiz_attempts a ON a.quiz_id = q.id AND a.user_id = ?
     WHERE q.module_id IN (${ph}) GROUP BY q.id`, userId, ...moduleIds).map((r) => [r.module_id, r]));
  const skills = new Map<string, string[]>();
  for (const r of db.all(`SELECT * FROM module_skills WHERE module_id IN (${ph})`, ...moduleIds)) {
    skills.set(r.module_id, [...(skills.get(r.module_id) ?? []), r.skill_id]);
  }
  const order = new Map(moduleIds.map((id, i) => [id, i]));
  const states: ModuleState[] = mods.map((m) => {
    const l = lessonCounts.get(m.id) ?? { total: 0, done: 0 };
    const lb = labCounts.get(m.id) ?? { total: 0, done: 0, started: 0 };
    const q = quizzes.get(m.id);
    const total = Number(l.total) + Number(lb.total) + (q ? 1 : 0);
    const done = Number(l.done ?? 0) + Number(lb.done ?? 0) + (q?.passed ? 1 : 0);
    // A chapter is validated by its checks, not by reading: the quiz passed (score at the pass mark, 70 %) and every lab passed.
    // A chapter without quiz nor lab is done when all its lessons are.
    const hasGate = Number(lb.total) > 0 || !!q;
    const validated = hasGate ? ((Number(lb.total) === 0 || Number(lb.done ?? 0) >= Number(lb.total)) && (!q || !!q.passed)) : (total > 0 && done === total);
    const raw = total ? Math.round((done / total) * 100) : 0;
    const pct = validated ? 100 : Math.min(raw, 99);
    const started = done > 0 || Number(lb.started ?? 0) > 0 || Number(q?.attempts ?? 0) > 0;
    const data = json.parse<any>(m.data, {});
    return {
      id: m.id, phase: m.phase, ord: m.ord, title: m.title, summary: m.summary, level: m.level, minutes: m.minutes,
      is_capstone: !!m.is_capstone,
      lessons: { total: Number(l.total), completed: Number(l.done ?? 0) },
      labs: { total: Number(lb.total), completed: Number(lb.done ?? 0) },
      quiz: q ? { id: q.id, best: q.best ?? null, passed: !!q.passed, attempts: Number(q.attempts), pass_score: q.pass_score } : null,
      pct,
      status: (pct === 100 ? 'completed' : started ? 'in_progress' : 'available') as ItemStatus,
      prerequisites: (data.intro?.prerequisites ?? []).filter((p: string) => order.has(p)),
      skills: skills.get(m.id) ?? [],
    };
  }).sort((a, b) => (order.get(a.id)! - order.get(b.id)!));
  // Locked = a prerequisite inside the plan is not completed yet (soft lock: still openable).
  const byId = new Map(states.map((s) => [s.id, s]));
  for (const s of states) {
    if (s.status === 'available' && s.prerequisites.some((p) => byId.get(p)?.status !== 'completed')) s.status = 'locked';
  }
  return states;
}

export function trajectory(states: ModuleState[]) {
  // Parts follow the plan's order (an added SQL Bootcamp comes before the dbt chapters), not the PHASES order.
  const first = new Map<number, number>();
  states.forEach((m, i) => { if (!first.has(m.phase)) first.set(m.phase, i); });
  const parts = [...PHASES].sort((a, b) => (first.get(a.phase) ?? Infinity) - (first.get(b.phase) ?? Infinity) || a.phase - b.phase);
  return parts.map((p) => {
    const mods = states.filter((m) => m.phase === p.phase);
    const pct = mods.length ? Math.round(mods.reduce((a, m) => a + m.pct, 0) / mods.length) : 0;
    const status: ItemStatus = !mods.length ? 'locked' : mods.every((m) => m.status === 'completed') ? 'completed'
      : mods.some((m) => m.status === 'completed' || m.status === 'in_progress') ? 'in_progress'
      : mods.every((m) => m.status === 'locked') ? 'locked' : 'available';
    const skillSet = [...new Set(mods.flatMap((m) => m.skills))];
    return { ...p, pct, status, modules: mods, skills: skillSet };
  }).filter((p) => p.modules.length > 0);
}

/** Latest answer per question → accuracy per skill, plus lab completion per skill. */
export function skillsMastery(db: Db, userId: number, moduleIds: string[]) {
  const skills = db.all('SELECT * FROM skills ORDER BY category, name');
  const latest = db.all(
    `SELECT a.question_id, a.is_correct FROM answers a
     WHERE a.user_id = ? AND a.id = (SELECT max(id) FROM answers b WHERE b.user_id = a.user_id AND b.question_id = a.question_id)`, userId);
  const correctByQ = new Map(latest.map((r) => [r.question_id, r.is_correct]));
  const qSkills = db.all('SELECT * FROM question_skills');
  const quizAgg = new Map<string, { c: number; t: number }>();
  for (const r of qSkills) {
    if (!correctByQ.has(r.question_id)) continue;
    const a = quizAgg.get(r.skill_id) ?? { c: 0, t: 0 };
    a.t++; a.c += correctByQ.get(r.question_id) ? 1 : 0;
    quizAgg.set(r.skill_id, a);
  }
  const ph = moduleIds.map(() => '?').join(',') || "''";
  const labAgg = new Map(db.all(
    `SELECT ls.skill_id, count(*) total, sum(CASE WHEN s.status = 'completed' THEN 1 ELSE 0 END) done
     FROM lab_skills ls JOIN labs l ON l.id = ls.lab_id
     LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
     WHERE l.module_id IN (${ph}) GROUP BY 1`, userId, ...moduleIds).map((r) => [r.skill_id, r]));
  const inPlan = new Set(db.all(`SELECT DISTINCT skill_id FROM module_skills WHERE module_id IN (${ph})`, ...moduleIds).map((r) => r.skill_id));
  return skills.filter((s) => inPlan.has(s.id)).map((s) => {
    const q = quizAgg.get(s.id);
    const l = labAgg.get(s.id);
    const quizPct = q ? (q.c / q.t) * 100 : null;
    const labPct = l && Number(l.done) > 0 ? (Number(l.done) / Number(l.total)) * 100 : null;
    const mastery = quizPct !== null && labPct !== null ? 0.6 * quizPct + 0.4 * labPct : quizPct ?? labPct;
    return {
      id: s.id, name: s.name, category: s.category,
      mastery: mastery === null ? null : Math.round(mastery),
      quiz_answers: q?.t ?? 0, labs_completed: Number(l?.done ?? 0), labs_total: Number(l?.total ?? 0),
    };
  });
}

export function readinessStatus(score: number) {
  if (score >= 80) return 'Ready for Certification';
  if (score >= 60) return 'Almost Ready';
  if (score >= 35) return 'Developing';
  return 'Not Ready';
}

export function certification(db: Db, userId: number, moduleIds: string[]) {
  const states = moduleStates(db, userId, moduleIds);
  const certModuleIds = new Set(db.all('SELECT DISTINCT module_id FROM module_objectives').map((r) => r.module_id));
  const certStates = states.filter((s) => certModuleIds.has(s.id));
  const training = certStates.length ? certStates.reduce((a, s) => a + s.pct, 0) / certStates.length : 0;
  const quizzes = certStates.filter((s) => s.quiz);
  const quiz = quizzes.length ? quizzes.reduce((a, s) => a + (s.quiz!.best ?? 0), 0) / quizzes.length : 0;
  const labsTotal = certStates.reduce((a, s) => a + s.labs.total, 0);
  const labs = labsTotal ? (certStates.reduce((a, s) => a + s.labs.completed, 0) / labsTotal) * 100 : 0;
  const mocks = db.all(
    `SELECT m.*, e.title FROM mock_attempts m JOIN mock_exams e ON e.id = m.mock_exam_id
     WHERE m.user_id = ? AND m.submitted_at IS NOT NULL ORDER BY m.submitted_at DESC`, userId)
    .map((m) => ({ ...m, domain_scores: json.parse(m.domain_scores, {}) }));
  const recent = mocks.slice(0, 3);
  const mock = recent.length ? Math.max(...recent.map((m) => m.score_pct * (m.mode === 'exam' ? 1 : 0.85))) : 0;
  const activeDays = Number(db.get(
    `SELECT count(DISTINCT date(created_at)) n FROM activity WHERE user_id = ? AND created_at >= datetime('now', '-14 days')`, userId)?.n ?? 0);
  const regularity = Math.min(1, activeDays / 8) * 100;
  const components = {
    training: Math.round(training), quizzes: Math.round(quiz), labs: Math.round(labs), mock_exams: Math.round(mock), regularity: Math.round(regularity),
  };
  const score = Math.round(0.25 * training + 0.25 * quiz + 0.15 * labs + 0.30 * mock + 0.05 * regularity);

  // Per-domain progress: module completion for the domain's objectives + answer accuracy on its questions.
  const domains = db.all('SELECT * FROM cert_domains ORDER BY ord');
  const objectives = db.all('SELECT * FROM cert_objectives ORDER BY ord');
  const modObj = db.all('SELECT * FROM module_objectives');
  const latest = db.all(
    `SELECT a.question_id, a.is_correct FROM answers a
     WHERE a.user_id = ? AND a.id = (SELECT max(id) FROM answers b WHERE b.user_id = a.user_id AND b.question_id = a.question_id)`, userId);
  const correctByQ = new Map(latest.map((r) => [r.question_id, r.is_correct]));
  const qObj = db.all('SELECT qo.*, o.domain_id FROM question_objectives qo JOIN cert_objectives o ON o.id = qo.objective_id');
  const stateById = new Map(states.map((s) => [s.id, s]));
  const domainRows = domains.map((d) => {
    const objs = objectives.filter((o) => o.domain_id === d.id);
    const objIds = new Set(objs.map((o) => o.id));
    const mids = [...new Set(modObj.filter((r) => objIds.has(r.objective_id)).map((r) => r.module_id))].filter((id) => stateById.has(id));
    const modPct = mids.length ? mids.reduce((a, id) => a + stateById.get(id)!.pct, 0) / mids.length : 0;
    const qs = [...new Set(qObj.filter((r) => r.domain_id === d.id).map((r) => r.question_id))].filter((q) => correctByQ.has(q));
    const acc = qs.length ? (qs.filter((q) => correctByQ.get(q)).length / qs.length) * 100 : null;
    const pct = acc === null ? modPct * 0.6 : 0.5 * modPct + 0.5 * acc;
    return {
      id: d.id, code: d.code, name: d.name, weight: d.weight, pct: Math.round(pct), accuracy: acc === null ? null : Math.round(acc),
      answered: qs.length, modules: mids, objectives: objs.map((o) => ({ id: o.id, text: o.text })),
    };
  });
  return {
    guide_version: domains[0]?.guide_version ?? null,
    score, status: readinessStatus(score), components, domains: domainRows, mocks,
    trajectory: certStates.map((s) => ({ id: s.id, title: s.title, status: s.status, pct: s.pct })),
  };
}

export function nextStep(db: Db, userId: number, states: ModuleState[]) {
  const current = states.find((s) => s.status === 'in_progress') ?? states.find((s) => s.status !== 'completed');
  if (!current) return null;
  const lesson = db.get(
    `SELECT l.id, l.title, l.minutes, l.kind FROM lessons l
     LEFT JOIN user_progress p ON p.item_type = 'lesson' AND p.item_id = l.id AND p.user_id = ?
     WHERE l.module_id = ? AND (p.status IS NULL OR p.status <> 'completed') ORDER BY l.ord LIMIT 1`, userId, current.id);
  if (lesson) return { type: 'lesson', id: lesson.id, title: lesson.title, minutes: lesson.minutes, module_id: current.id, module_title: current.title, description: `${lesson.kind === 'demo' ? 'Guided demo' : 'Lesson'} · ${current.title}` };
  const lab = db.get(
    `SELECT l.id, l.title, l.minutes, l.data FROM labs l LEFT JOIN lab_sessions s ON s.lab_id = l.id AND s.user_id = ?
     WHERE l.module_id = ? AND (s.status IS NULL OR s.status <> 'completed') ORDER BY l.ord LIMIT 1`, userId, current.id);
  if (lab) return { type: 'lab', id: lab.id, title: lab.title, minutes: lab.minutes, module_id: current.id, module_title: current.title, description: json.parse<any>(lab.data, {}).objective ?? '' };
  if (current.quiz && !current.quiz.passed) return { type: 'quiz', id: current.quiz.id, title: `${current.title} — quiz`, minutes: 10, module_id: current.id, module_title: current.title, description: 'Validate the module with the quiz.' };
  return null;
}

export function recommendations(db: Db, userId: number, states: ModuleState[], skills: ReturnType<typeof skillsMastery>, lang: Lang = 'en') {
  const T = makeT(lang); const P = makeP(lang, T);
  const recs: { kind: string; title: string; detail: string; link: string }[] = [];
  const weak = skills.filter((s) => s.mastery !== null && s.mastery < 70).sort((a, b) => a.mastery! - b.mastery!);
  const strong = skills.filter((s) => s.mastery !== null && s.mastery >= 80).sort((a, b) => b.mastery! - a.mastery!);
  for (const s of weak.slice(0, 3)) {
    const mod = states.find((m) => m.skills.includes(s.id) && m.status !== 'completed') ?? states.find((m) => m.skills.includes(s.id));
    recs.push({ kind: 'skill', title: T('Strengthen {0}', s.name), detail: `${T('Current mastery {0}%.', s.mastery!)}${mod ? ` ${T('Revisit "{0}".', mod.title)}` : ''}`, link: mod ? `/app/modules/${mod.id}` : '/app/errors' });
  }
  const openErrors = Number(db.get('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NULL', userId)?.n ?? 0);
  if (openErrors) recs.push({ kind: 'errors', title: T('Review {0}', P(openErrors, '{0} open mistake', '{0} open mistakes')), detail: T('Your Error Notebook lists questions to revisit.'), link: '/app/errors' });
  const failedQuiz = states.find((m) => m.quiz && m.quiz.attempts > 0 && !m.quiz.passed);
  if (failedQuiz) recs.push({ kind: 'quiz', title: T('Retake the {0} quiz', failedQuiz.title), detail: T('Best score {0}% — pass mark {1}%.', failedQuiz.quiz!.best ?? 0, failedQuiz.quiz!.pass_score), link: `/app/quiz/${failedQuiz.quiz!.id}` });
  let summary = '';
  if (strong.length || weak.length) {
    summary = strong.length ? T('You master {0} well.', strong.slice(0, 2).map((s) => s.name).join(T(' and '))) : '';
    if (weak.length) summary += ` ${T('Before the exam, strengthen {0}.', weak.slice(0, 3).map((s) => s.name).join(', '))}`;
  } else {
    summary = T('Complete a few lessons, labs and quizzes to receive personalised recommendations.');
  }
  return { summary: summary.trim(), items: recs };
}

export function learningStats(db: Db, userId: number) {
  const seconds = Number(db.get("SELECT coalesce(sum(seconds), 0) s FROM activity WHERE user_id = ?", userId)?.s ?? 0);
  const last = db.get("SELECT kind, label, ref, created_at FROM activity WHERE user_id = ? AND kind <> 'heartbeat' ORDER BY id DESC LIMIT 1", userId);
  const lastSeen = db.get("SELECT max(created_at) t FROM activity WHERE user_id = ?", userId)?.t ?? null;
  const quizzes = Number(db.get('SELECT count(*) n FROM quiz_attempts WHERE user_id = ?', userId)?.n ?? 0);
  const avg = db.get('SELECT avg(score_pct) a FROM quiz_attempts WHERE user_id = ?', userId)?.a;
  const recentScores = db.all(
    `SELECT a.score_pct, a.submitted_at, q.title FROM quiz_attempts a JOIN quizzes q ON q.id = a.quiz_id
     WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 6`, userId);
  return {
    learning_minutes: Math.round(seconds / 60), quizzes_taken: quizzes, average_score: avg == null ? null : Math.round(avg),
    last_activity: last ?? null, last_seen_at: lastSeen, recent_scores: recentScores,
  };
}

export function logActivity(db: Db, userId: number, kind: string, ref: string | null, label: string | null, seconds = 0) {
  db.run('INSERT INTO activity (user_id, kind, ref, label, seconds) VALUES (?,?,?,?,?)', userId, kind, ref, label, seconds);
}
