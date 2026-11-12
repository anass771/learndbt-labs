/**
 * Badges. The catalogue lives in code (each rule is code anyway) and is synchronised into the
 * `achievements` table at start-up, so earned badges (`user_achievements`) are kept across versions.
 * Each badge reads one metric of the learner and is earned when that metric reaches `min`.
 */
import { Db, json } from '../db.js';
import { activeSession, certification, moduleStates, PHASE_GROUPS, trajectory } from './analytics.js';

export type Tier = 'bronze' | 'silver' | 'gold';
export type Category = 'journey' | 'practice' | 'mastery' | 'pace' | 'community';
type Txt = { en: string; fr: string };
export interface Badge { id: string; category: Category; tier: Tier; icon: string; title: Txt; description: Txt; metric: Metric; min: number }

type Metric =
  | 'lessons' | 'labs' | 'labs_no_hint' | 'labs_first_try' | 'capstone' | 'plan_pct'
  | 'phase_1' | 'phase_2' | 'phase_3' | 'phase_4'
  | 'quiz_perfect' | 'quiz_first_try' | 'errors_resolved' | 'mock_passed' | 'readiness'
  | 'active_days' | 'streak' | 'items_7d' | 'minutes_7d' | 'weekend' | 'comeback'
  | 'questions' | 'pinned_answers' | 'feedback';

const b = (id: string, category: Category, tier: Tier, icon: string, en: [string, string], fr: [string, string], metric: Metric, min: number): Badge =>
  ({ id, category, tier, icon, title: { en: en[0], fr: fr[0] }, description: { en: en[1], fr: fr[1] }, metric, min });

export const BADGES: Badge[] = [
  // Journey: the learning plan, phase by phase
  b('first-lesson', 'journey', 'bronze', 'play', ['First step', 'Complete your first lesson'], ['Premier pas', 'Terminer votre première leçon'], 'lessons', 1),
  b('phase-1', 'journey', 'silver', 'book', ['Foundations laid', 'Complete Part I — Foundations refresh'], ['Fondations posées', 'Terminer la partie I — Remise à niveau'], 'phase_1', 100),
  b('phase-2', 'journey', 'silver', 'code', ['Builder', 'Complete Part II — Building with dbt'], ['Bâtisseur', 'Terminer la partie II — Construire avec dbt'], 'phase_2', 100),
  b('phase-3', 'journey', 'silver', 'target', ['Engineer', 'Complete Parts III to VII — governance, tests, docs, debugging and CI'], ['Ingénieur', 'Terminer les parties III à VII — gouvernance, tests, docs, débogage et CI'], 'phase_3', 100),
  b('phase-4', 'journey', 'gold', 'flag', ['Production ready', 'Complete Parts VIII and IX — capstone and exam mastery'], ['Prêt pour la prod', 'Terminer les parties VIII et IX — capstone et préparation à l’examen'], 'phase_4', 100),
  b('capstone', 'journey', 'gold', 'folder', ['Capstone architect', 'Finish the capstone project'], ['Architecte du capstone', 'Terminer le projet capstone'], 'capstone', 1),
  b('graduate', 'journey', 'gold', 'cert', ['Graduate', 'Finish your whole learning plan'], ['Diplômé·e', 'Terminer tout votre parcours'], 'plan_pct', 100),
  // Practice: labs
  b('first-lab', 'practice', 'bronze', 'lab', ['Hands on', 'Complete your first lab'], ['Les mains dans le code', 'Terminer votre premier lab'], 'labs', 1),
  b('five-labs', 'practice', 'silver', 'lab', ['Lab regular', 'Complete 5 labs'], ['Habitué des labs', 'Terminer 5 labs'], 'labs', 5),
  b('fifteen-labs', 'practice', 'gold', 'lab', ['Lab veteran', 'Complete 15 labs'], ['Vétéran des labs', 'Terminer 15 labs'], 'labs', 15),
  b('no-hints', 'practice', 'silver', 'bulb', ['Autonomous', 'Complete 3 labs without any hint'], ['Autonome', 'Terminer 3 labs sans aucun indice'], 'labs_no_hint', 3),
  b('first-try', 'practice', 'silver', 'target', ['Sharpshooter', 'Validate every step of 3 labs on the first try'], ['Du premier coup', 'Valider toutes les étapes de 3 labs du premier coup'], 'labs_first_try', 3),
  // Mastery: quizzes, errors, exam
  b('perfect-quiz', 'mastery', 'silver', 'spark', ['Flawless', 'Score 100% on a quiz'], ['Sans-faute', 'Obtenir 100 % à un quiz'], 'quiz_perfect', 1),
  b('quick-learner', 'mastery', 'silver', 'exam', ['Quick learner', 'Pass 5 quizzes on the first attempt'], ['Vif d’esprit', 'Réussir 5 quiz du premier coup'], 'quiz_first_try', 5),
  b('error-hunter', 'mastery', 'silver', 'notebook', ['Error hunter', 'Resolve 10 questions of your Error Notebook'], ['Chasseur d’erreurs', 'Corriger 10 questions de votre carnet d’erreurs'], 'errors_resolved', 10),
  b('mock-pass', 'mastery', 'gold', 'clock', ['Exam ready', 'Pass a mock exam in exam mode'], ['Prêt pour l’examen', 'Réussir un examen blanc en mode examen'], 'mock_passed', 1),
  b('cert-ready', 'mastery', 'gold', 'cert', ['Certification ready', 'Reach 80% certification readiness'], ['Prêt·e pour la certif', 'Atteindre 80 % de préparation à la certification'], 'readiness', 80),
  // Pace: encouragement for a steady or intense rhythm
  b('streak-3', 'pace', 'bronze', 'spark', ['Warming up', 'Learn 3 days in a row'], ['En jambes', 'Apprendre 3 jours d’affilée'], 'streak', 3),
  b('streak-7', 'pace', 'silver', 'history', ['Regular', 'Learn on 7 different days'], ['Régulier', 'Apprendre sur 7 jours différents'], 'active_days', 7),
  b('on-fire', 'pace', 'gold', 'spark', ['On fire', 'Learn 7 days in a row'], ['En feu', 'Apprendre 7 jours d’affilée'], 'streak', 7),
  b('sprint', 'pace', 'silver', 'arrow', ['Sprint', 'Complete 10 lessons or labs within 7 days'], ['Sprint', 'Terminer 10 leçons ou labs en 7 jours'], 'items_7d', 10),
  b('marathon', 'pace', 'gold', 'clock', ['Marathon', 'Spend 5 hours learning within 7 days'], ['Marathon', 'Passer 5 heures à apprendre en 7 jours'], 'minutes_7d', 300),
  b('weekend', 'pace', 'bronze', 'history', ['Weekend warrior', 'Learn on a Saturday and the Sunday after'], ['Guerrier du week-end', 'Apprendre un samedi et le dimanche suivant'], 'weekend', 1),
  b('comeback', 'pace', 'bronze', 'refresh', ['Comeback', 'Get back to learning after a 2-week break'], ['Le retour', 'Reprendre l’apprentissage après 2 semaines de pause'], 'comeback', 1),
  // Community
  b('curious', 'community', 'bronze', 'chat', ['Curious mind', 'Ask your first question in a discussion'], ['Esprit curieux', 'Poser votre première question dans une discussion'], 'questions', 1),
  b('helper', 'community', 'silver', 'user', ['Helper', 'Have an answer pinned by a trainer'], ['Coup de main', 'Voir une de vos réponses épinglée par un formateur'], 'pinned_answers', 1),
  b('voice', 'community', 'bronze', 'flag', ['Voice heard', 'Share your feedback on the training'], ['Votre avis compte', 'Donner votre avis sur la formation'], 'feedback', 1),
];

export const CATEGORY_TITLES: Record<Category, Txt> = {
  journey: { en: 'Journey', fr: 'Parcours' }, practice: { en: 'Practice', fr: 'Pratique' }, mastery: { en: 'Mastery', fr: 'Maîtrise' },
  pace: { en: 'Pace', fr: 'Rythme' }, community: { en: 'Community', fr: 'Communauté' },
};

/** Writes the catalogue into the achievements table (upsert: earned badges are never lost). */
export function syncBadges(db: Db) {
  for (const x of BADGES) {
    db.run(`INSERT INTO achievements (id, title, description, rule) VALUES (?,?,?,?)
            ON CONFLICT (id) DO UPDATE SET title = excluded.title, description = excluded.description, rule = excluded.rule`,
      x.id, x.title.en, x.description.en, json.str({ metric: x.metric, min: x.min }));
  }
}

const day = (d: string) => Date.parse(d + 'T00:00:00Z') / 86400_000;

/** Every metric used by the badges, for one learner. */
export function badgeMetrics(db: Db, uid: number): Record<Metric, number> {
  const n = (sql: string, ...p: any[]) => Number(db.get(sql, ...p)?.n ?? 0);
  const session = activeSession(db, uid);
  const states = session ? moduleStates(db, uid, session.module_ids) : [];
  const traj = trajectory(states);
  const groupPct = (g: number) => {
    const ps = traj.filter((p) => PHASE_GROUPS[g].includes(p.phase));
    if (!ps.length) return 0;
    return ps.every((p) => p.status === 'completed') ? 100 : Math.round(ps.reduce((a, p) => a + p.pct, 0) / ps.length);
  };
  const items = states.reduce((a, s) => a + s.lessons.total + s.labs.total + (s.quiz ? 1 : 0), 0);
  const done = states.reduce((a, s) => a + s.lessons.completed + s.labs.completed + (s.quiz?.passed ? 1 : 0), 0);

  const labs = db.all("SELECT s.attempts, s.hints_revealed, l.data, l.is_capstone FROM lab_sessions s JOIN labs l ON l.id = s.lab_id WHERE s.user_id = ? AND s.status = 'completed'", uid);
  const steps = (data: string) => json.parse<{ steps: unknown[] }>(data, { steps: [] }).steps.length;
  const hints = (h: string) => Object.values(json.parse<Record<string, number>>(h, {})).reduce((a, x) => a + x, 0);

  // Days with learning activity, for streaks, weekends and comebacks.
  const days = db.all('SELECT DISTINCT date(created_at) d FROM activity WHERE user_id = ? ORDER BY d', uid).map((r) => day(r.d));
  let streak = days.length ? 1 : 0; let run = 1; let comeback = 0; let weekend = 0;
  for (let i = 1; i < days.length; i++) {
    run = days[i] - days[i - 1] === 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
    if (days[i] - days[i - 1] >= 14) comeback = 1;
  }
  const set = new Set(days);
  for (const d of days) if (new Date(d * 86400_000).getUTCDay() === 6 && set.has(d + 1)) weekend = 1;

  return {
    lessons: n("SELECT count(*) n FROM user_progress WHERE user_id = ? AND item_type = 'lesson' AND status = 'completed'", uid),
    labs: labs.length,
    labs_no_hint: labs.filter((l) => hints(l.hints_revealed) === 0).length,
    labs_first_try: labs.filter((l) => l.attempts <= steps(l.data)).length,
    capstone: labs.filter((l) => l.is_capstone).length,
    plan_pct: items ? Math.round((done / items) * 100) : 0,
    phase_1: groupPct(1), phase_2: groupPct(2), phase_3: groupPct(3), phase_4: groupPct(4),
    quiz_perfect: n('SELECT count(*) n FROM quiz_attempts WHERE user_id = ? AND score_pct = 100', uid),
    quiz_first_try: n('SELECT count(*) n FROM quiz_attempts a WHERE a.user_id = ? AND a.passed = 1 AND a.id = (SELECT min(id) FROM quiz_attempts b WHERE b.user_id = a.user_id AND b.quiz_id = a.quiz_id)', uid),
    errors_resolved: n('SELECT count(*) n FROM error_notebook WHERE user_id = ? AND resolved_at IS NOT NULL', uid),
    mock_passed: n("SELECT count(*) n FROM mock_attempts WHERE user_id = ? AND mode = 'exam' AND passed = 1", uid),
    readiness: session ? certification(db, uid, session.module_ids).score : 0,
    active_days: days.length,
    streak,
    items_7d: n("SELECT count(*) n FROM user_progress WHERE user_id = ? AND item_type = 'lesson' AND status = 'completed' AND completed_at >= datetime('now','-7 days')", uid)
      + n("SELECT count(*) n FROM lab_sessions WHERE user_id = ? AND status = 'completed' AND completed_at >= datetime('now','-7 days')", uid),
    minutes_7d: Math.round(n("SELECT coalesce(sum(seconds),0) n FROM activity WHERE user_id = ? AND created_at >= datetime('now','-7 days')", uid) / 60),
    weekend, comeback,
    questions: n('SELECT count(*) n FROM discussion_posts WHERE user_id = ? AND parent_id IS NULL', uid),
    pinned_answers: n('SELECT count(*) n FROM discussion_posts WHERE user_id = ? AND parent_id IS NOT NULL AND pinned = 1', uid),
    feedback: n('SELECT count(*) n FROM training_feedback WHERE user_id = ?', uid),
  };
}

/** Awards newly earned badges and returns them (most prestigious first). */
export function evaluateAchievements(db: Db, userId: number): { id: string; tier: Tier; icon: string; category: Category; title: Txt }[] {
  const owned = new Set(db.all('SELECT achievement_id FROM user_achievements WHERE user_id = ?', userId).map((r) => r.achievement_id));
  const todo = BADGES.filter((x) => !owned.has(x.id));
  if (!todo.length) return [];
  const m = badgeMetrics(db, userId);
  const rank = { gold: 0, silver: 1, bronze: 2 };
  const earned = todo.filter((x) => m[x.metric] >= x.min);
  for (const x of earned) db.run('INSERT OR IGNORE INTO user_achievements (user_id, achievement_id) VALUES (?,?)', userId, x.id);
  return earned.sort((a, c) => rank[a.tier] - rank[c.tier]).map((x) => ({ id: x.id, tier: x.tier, icon: x.icon, category: x.category, title: x.title }));
}

/** Full catalogue for one learner: earned date, or progress towards the badge. */
export function badgesFor(db: Db, uid: number) {
  const m = badgeMetrics(db, uid);
  const earned = new Map(db.all('SELECT achievement_id, earned_at FROM user_achievements WHERE user_id = ?', uid).map((r) => [r.achievement_id, r.earned_at]));
  // Phase badges of phases that are not in the learner's plan cannot be earned: they are not listed.
  const session = activeSession(db, uid);
  const phases = new Set(session ? moduleStates(db, uid, session.module_ids).map((s) => s.phase) : []);
  const reachable = (x: Badge) => !/^phase_\d$/.test(x.metric) || PHASE_GROUPS[Number(x.metric.slice(6))].some((p) => phases.has(p)) || earned.has(x.id);
  return BADGES.filter(reachable).map((x) => ({
    id: x.id, category: x.category, tier: x.tier, icon: x.icon, title: x.title, description: x.description,
    earned_at: earned.get(x.id) ?? null, value: Math.min(m[x.metric], x.min), min: x.min,
    unit: /^phase_|plan_pct|readiness/.test(x.metric) ? '%' : x.metric === 'minutes_7d' ? 'min' : '',
  }));
}
