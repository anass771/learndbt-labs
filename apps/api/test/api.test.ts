import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { Db } from '../src/db.js';
import { ensureSeeded } from '../src/seed.js';
import { importContent, loadContent, shuffleOptions, validateContent } from '../src/content.js';
import { config } from '../src/config.js';
import { isCorrect } from '../src/services/quiz.js';
import { startLearningSession } from '../src/services/sessions.js';

// Unit tests never reach a real Workspace Service (port 9 = discard, nothing listens).
config.workspaceInternalUrl = 'http://127.0.0.1:9';
const db = new Db(':memory:');
ensureSeeded(db, { demo: true });
const app = buildApp(db);

async function login(email: string, password: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  assert.equal(r.statusCode, 200, r.body);
  const cookie = String(r.headers['set-cookie']).split(';')[0];
  return (method: string, url: string, payload?: unknown, extra: Record<string, string> = {}) =>
    app.inject({ method: method as any, url, payload: payload as any, headers: { cookie, ...extra, ...(payload !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : {}) } });
}

/** The correct response for any question type (fill: the first accepted value of every blank). */
function rightAnswer(q: { type: string; answer: string; extra?: string }) {
  if (q.type === 'fill') return (JSON.parse(q.extra || '{}').blanks as string[][]).map((b) => b[0]);
  return JSON.parse(q.answer);
}

describe('content', () => {
  it('is referentially valid', () => {
    assert.deepEqual(validateContent(loadContent(config.contentDir)), []);
  });
  it('shuffles options deterministically and keeps answers consistent', () => {
    const q = { id: 'x1', type: 'single', prompt: '', options: ['a', 'b', 'c', 'd'], answer: [1] };
    const s1 = shuffleOptions(q); const s2 = shuffleOptions(q);
    assert.deepEqual(s1, s2);
    assert.equal(s1.options[s1.answer[0]], 'b');
    assert.deepEqual(shuffleOptions({ ...q, type: 'true_false', options: ['True', 'False'] }).options, ['True', 'False']);
  });

  it('grades every exam format', () => {
    assert.ok(isCorrect({ type: 'multiple', answer: [0, 2] }, [2, 0]), 'multiple: order does not matter');
    assert.ok(isCorrect({ type: 'domc', answer: [1, 0, 1] }, [1, 0, 1]));
    assert.ok(!isCorrect({ type: 'domc', answer: [1, 0, 1] }, [1, 1, 1]), 'domc: every judgment must be right');
    assert.ok(isCorrect({ type: 'ordering', answer: [2, 0, 1] }, [2, 0, 1]));
    assert.ok(!isCorrect({ type: 'ordering', answer: [2, 0, 1] }, [0, 1, 2]), 'ordering: position matters');
    assert.ok(isCorrect({ type: 'matching', answer: [1, 0] }, [1, 0]));
    assert.ok(isCorrect({ type: 'hotspot', answer: [3] }, [3]));
    const fill = { type: 'fill', answer: [], extra: { blanks: [['having'], ['state', '--state']] } };
    assert.ok(isCorrect(fill, [' HAVING ', '`state`']), 'fill: case, spaces and backticks are ignored');
    assert.ok(!isCorrect(fill, ['having']), 'fill: every blank is required');
    assert.ok(!isCorrect(fill, ['where', 'state']));
  });

  it('imports the whole book: one module per chapter, all questions, 3 fixed mock exams', () => {
    const c = loadContent(config.contentDir);
    assert.equal(c.modules.filter((m) => !m.track).length, 28);
    const bootcamp = c.modules.filter((m) => m.track === 'sql-bootcamp');
    assert.equal(bootcamp.length, 38, 'the SQL Bootcamp: 34 chapters and 4 project parts');
    assert.ok(bootcamp.every((m) => m.phase >= 10 && m.lessons.length > 0 && m.lessons.every((l) => l.body.trim())));
    assert.ok(c.modules.reduce((a, m) => a + (m.quiz?.questions.length ?? 0), 0) >= 450);
    const fixed = c.mock.exams.filter((e: any) => e.questions?.length);
    assert.deepEqual(fixed.map((e: any) => e.questions.length), [65, 65, 65]);
  });
});

describe('auth', () => {
  it('registers, rejects duplicates and weak input', async () => {
    let r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'new@x.io', name: 'New', password: 'longenough', consent: true } });
    assert.equal(r.statusCode, 200);
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'NEW@x.io', name: 'New', password: 'longenough', consent: true } });
    assert.equal(r.statusCode, 409);
    r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'bad', name: 'N', password: 'x' } });
    assert.equal(r.statusCode, 400);
  });
  it('rejects wrong passwords and anonymous access', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'demo@learndbt.dev', password: 'nope' } });
    assert.equal(r.statusCode, 401);
    assert.equal((await app.inject({ method: 'GET', url: '/api/me/dashboard' })).statusCode, 401);
  });
  it('requires JSON for mutations (CSRF guard)', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/logout', payload: 'x=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    assert.equal(r.statusCode, 415);
  });
});

describe('learning journey', () => {
  let as: Awaited<ReturnType<typeof login>>;
  before(async () => { as = await login('demo@learndbt.dev', 'demo1234'); });

  it('requires a learning session before the dashboard', async () => {
    const r = await as('GET', '/api/me/dashboard');
    assert.equal(r.statusCode, 409);
  });

  it('creates a session from a plan and a custom plan', async () => {
    let r = await as('POST', '/api/me/session', { plan_id: 'custom', module_ids: [] });
    assert.equal(r.statusCode, 400);
    r = await as('POST', '/api/me/session', { plan_id: 'custom', module_ids: ['c18-data-tests', 'c07-models-sources-dag'] });
    assert.deepEqual(r.json().session.module_ids, ['c07-models-sources-dag', 'c18-data-tests']);
    r = await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', level: 'intermediate', known_skills: ['sql'], target_date: '2027-03-01' });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().session.module_ids.length, 28, 'dbt only by default: one module per book chapter (0 to 27)');
    assert.equal(r.json().session.with_sql, false);
    r = await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', level: 'intermediate', known_skills: ['sql'], target_date: '2027-03-01', sql: true });
    assert.equal(r.json().session.module_ids.length, 28 + 38, 'the chapters plus the SQL Bootcamp');
    assert.equal(r.json().session.with_sql, true);
  });

  it('adds the SQL Bootcamp only when chosen, right after Start here', async () => {
    const cat = (await as('GET', '/api/catalog')).json();
    const sql: string[] = cat.tracks['sql-bootcamp'];
    assert.equal(sql.length, 38);
    assert.ok(!cat.plans.some((p: any) => p.id === 'sql-bootcamp'), 'no separate SQL Bootcamp plan');
    for (const p of cat.plans.filter((x: any) => !x.is_custom)) assert.ok(!p.module_ids.some((id: string) => sql.includes(id)), `${p.id}: plans are dbt only`);
    let r = await as('POST', '/api/me/session', { plan_id: 'certification', sql: true });
    const ids: string[] = r.json().session.module_ids;
    assert.equal(ids.length, 22 + 38);
    assert.equal(ids[0], 'c00-start-here');
    assert.deepEqual(ids.slice(1, 39), sql, 'the SQL Bootcamp after Start here, in course order');
    assert.equal(ids[39], 'c06-first-project');
    let p = (await as('GET', '/api/me/plan')).json();
    assert.deepEqual(p.phases.map((ph: any) => ph.phase).slice(0, 6), [0, 10, 11, 12, 13, 2]);
    assert.equal(p.session.with_sql, true);
    // without the choice: no SQL lessons at all in the plan
    r = await as('POST', '/api/me/session', { plan_id: 'certification', sql: false });
    assert.equal(r.json().session.module_ids.length, 22);
    p = (await as('GET', '/api/me/plan')).json();
    assert.ok(!p.phases.some((ph: any) => ph.phase >= 10));
    // a plan change without the option keeps the learner's current choice
    const uid = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'")!.id;
    await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', sql: true });
    startLearningSession(db, uid, 'certification', {});
    assert.equal(JSON.parse(db.get("SELECT module_ids FROM learning_sessions WHERE user_id = ? AND status = 'active'", uid)!.module_ids).length, 22 + 38, 'keeps SQL');
    startLearningSession(db, uid, 'certification', { sql: false });
    assert.equal(JSON.parse(db.get("SELECT module_ids FROM learning_sessions WHERE user_id = ? AND status = 'active'", uid)!.module_ids).length, 22, 'removed on request');
    // existing accounts with SQL keep it after a content import
    await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', sql: true });
    importContent(db, loadContent(config.contentDir));
    assert.equal(JSON.parse(db.get("SELECT module_ids FROM learning_sessions WHERE user_id = ? AND status = 'active'", uid)!.module_ids).length, 28 + 38);
    // (the old plan row is gone, as in a database from before: foreign keys are off for this simulation only)
    db.raw.exec('PRAGMA foreign_keys = OFF');
    db.run("UPDATE learning_sessions SET plan_id = 'sql-bootcamp' WHERE user_id = ? AND status = 'active'", uid);
    db.raw.exec('PRAGMA foreign_keys = ON');
    importContent(db, loadContent(config.contentDir));
    assert.equal(db.get("SELECT count(*) n FROM learning_sessions WHERE user_id = ? AND status = 'active'", uid)!.n, 0, 'a session on a removed plan is archived');
    r = await as('POST', '/api/me/session', { plan_id: 'analytics-engineer', level: 'intermediate', known_skills: ['sql'], target_date: '2027-03-01' });
    assert.equal(r.json().session.module_ids.length, 28);
  });

  it('builds the dashboard, plan and next step', async () => {
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.progress.modules_total, 28, 'dbt only: the SQL Bootcamp is not in the plan');
    assert.deepEqual(d.trajectory.map((p: any) => p.phase), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], 'the journey is the book only');
    assert.equal(d.next_step.type, 'lesson');
    assert.equal(d.next_step.id, 'c00-s00');
    const p = (await as('GET', '/api/me/plan')).json();
    assert.equal(p.phases.length, 10, 'the book parts 0 to IX');
    assert.deepEqual(p.phases.slice(0, 3).map((ph: any) => ph.phase), [0, 1, 2]);
    assert.equal(p.phases.find((ph: any) => ph.phase === 1).modules[1].status, 'locked', 'Chapter 2 requires chapter 1 first');
  });

  it('completes lessons and moves the next step', async () => {
    const lessons = db.all("SELECT id FROM lessons WHERE module_id = 'c00-start-here' ORDER BY ord").map((l) => l.id);
    assert.ok(lessons.length >= 5);
    for (const l of lessons) assert.equal((await as('POST', `/api/lessons/${l}/complete`)).statusCode, 200);
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.next_step.type, 'lab', 'after the lessons of chapter 0 comes its lab');
    assert.ok(d.achievements.find((a: any) => a.id === 'first-lesson').earned_at);
  });

  it('grades a quiz, fills and resolves the Error Notebook', async () => {
    const quiz = (await as('GET', '/api/quizzes/c00-quiz')).json();
    assert.ok(quiz.questions.every((q: any) => !('answer' in q) && !('blanks' in q)), 'answers must not leak');
    const all = db.all("SELECT id, type, answer, extra FROM questions WHERE quiz_id = 'c00-quiz' ORDER BY ord");
    const right = Object.fromEntries(all.map((q) => [q.id, rightAnswer(q)]));
    assert.equal(all[0].type, 'single');
    const wrongOnFirst = { ...right, [all[0].id]: [(right[all[0].id][0] + 1) % 2] };
    let r = await as('POST', '/api/quizzes/c00-quiz/attempts', { responses: wrongOnFirst, duration_s: 42 });
    assert.equal(r.json().score_pct, Math.round((100 * (all.length - 1)) / all.length));
    assert.equal(r.json().passed, true);
    const res = (await as('GET', `/api/quiz-attempts/${r.json().attempt_id}`)).json();
    assert.equal(res.attempt.correct, all.length - 1);
    assert.equal(res.questions.filter((q: any) => !q.correct).length, 1);
    let errors = (await as('GET', '/api/me/errors')).json();
    assert.equal(errors.entries.filter((e: any) => !e.resolved_at).length, 1);
    // Retry correctly from the notebook → resolved
    r = await as('POST', `/api/me/errors/${errors.entries[0].id}/retry`, { given: right[all[0].id] });
    assert.equal(r.json().correct, true);
    errors = (await as('GET', '/api/me/errors')).json();
    assert.equal(errors.entries.filter((e: any) => !e.resolved_at).length, 0);
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.equal(d.progress.modules_completed, 0, 'chapter 0 still has its lab to do');
    assert.ok(d.skills.find((s: any) => s.id === 'data-foundations').mastery !== null);
  });

  it('corrects a quiz question by question: a mistake enters the notebook at once, and only once', async () => {
    const all = db.all("SELECT id, type, answer, extra FROM questions WHERE quiz_id = 'c00-quiz' ORDER BY ord");
    const first = all[0];
    const good = rightAnswer(first);
    const wrong = [(good[0] + 1) % 2];
    const uid = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'")!.id;
    const entry = () => db.get('SELECT * FROM error_notebook WHERE user_id = ? AND question_id = ?', uid, first.id)!;
    const before = entry().occurrences;
    let r = await as('POST', '/api/quizzes/c00-quiz/check', { question_id: first.id, given: wrong });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().correct, false);
    assert.ok('answer' in r.json() && r.json().notebook_id, 'the answer, the explanation and the notebook entry come back');
    assert.equal(entry().occurrences, before + 1);
    assert.equal(entry().resolved_at, null);
    assert.equal((await as('PATCH', `/api/me/errors/${r.json().notebook_id}`, { note: 'Indentation = structure' })).statusCode, 200);
    assert.equal(entry().note, 'Indentation = structure');
    assert.equal((await as('POST', '/api/quizzes/c00-quiz/check', { question_id: 'nope', given: [0] })).statusCode, 400);
    // The final attempt does not count the mistake a second time
    const right = Object.fromEntries(all.map((q) => [q.id, rightAnswer(q)]));
    await as('POST', '/api/quizzes/c00-quiz/attempts', { responses: { ...right, [first.id]: wrong }, checked: [first.id], duration_s: 30 });
    assert.equal(entry().occurrences, before + 1, 'not counted twice');
    // A correct answer resolves it
    r = await as('POST', '/api/quizzes/c00-quiz/check', { question_id: first.id, given: good });
    assert.equal(r.json().correct, true);
    assert.notEqual(entry().resolved_at, null);
  });

  it('runs a mock exam with domain analysis', async () => {
    let r = await as('POST', '/api/mock-exams/mock-quick/attempts', { mode: 'practice' });
    const id = r.json().attempt_id;
    const a = (await as('GET', `/api/mock-attempts/${id}`)).json();
    assert.equal(a.questions.length, 15);
    assert.equal(new Set(a.questions.map((q: any) => q.id)).size, 15, 'no duplicate question');
    const first = a.questions[0];
    r = await as('POST', `/api/mock-attempts/${id}/check`, { question_id: first.id, given: [0] });
    assert.ok('correct' in r.json());
    const answers = Object.fromEntries(db.all(`SELECT id, type, answer, extra FROM questions WHERE id IN (${a.questions.map(() => '?').join(',')})`, ...a.questions.map((q: any) => q.id)).map((q) => [q.id, rightAnswer(q)]));
    assert.equal((await as('PUT', `/api/mock-attempts/${id}/responses`, { responses: answers, flagged: [first.id] })).statusCode, 200);
    r = await as('POST', `/api/mock-attempts/${id}/submit`, {});
    assert.equal(r.statusCode, 200);
    const res = (await as('GET', `/api/mock-attempts/${id}`)).json();
    assert.equal(res.attempt.score_pct, 100);
    assert.ok(res.domains.some((d: any) => d.total > 0));
    const cert = (await as('GET', '/api/certification')).json();
    assert.ok(cert.score > 0);
    assert.equal(cert.domains.length, 8);
    assert.equal(cert.mocks.length, 1);
  });

  it('shows the Today page, lesson checkpoints and the course search', async () => {
    const d = (await as('GET', '/api/me/dashboard')).json();
    assert.ok(d.today.week >= 1 && d.today.mission.length >= 1, 'a mission for today');
    assert.equal(d.today.conditions.length, 4, "the book's four conditions to book the exam");
    assert.ok(d.today.objectives.some((o: any) => o.id === '1.11'));
    const l = (await as('GET', '/api/lessons/c04-s04')).json();
    assert.ok(l.checkpoints.length >= 1 && l.checkpoints.every((q: any) => !('answer' in q)), 'checkpoints without answers');
    const q = db.get('SELECT type, answer, extra FROM questions WHERE id = ?', l.checkpoints[0].id)!;
    let r = await as('POST', '/api/lessons/c04-s04/checkpoint', { question_id: l.checkpoints[0].id, given: rightAnswer(q as any) });
    assert.equal(r.json().correct, true);
    assert.equal((await as('POST', '/api/lessons/c04-s04/checkpoint', { question_id: 'mock-1-q01', given: [0] })).statusCode, 404, 'only the lesson checkpoints');
    r = await as('GET', '/api/search?q=incremental%20strategy');
    const res = r.json().results;
    assert.ok(res.length > 0 && res.some((x: any) => x.kind === 'lesson' && /incremental/i.test(x.title)));
  });

  it('keeps the mission of the day, trains on one objective, reviews a chapter and stores highlights', async () => {
    // The mission is frozen for the day: a finished item stays on the list, ticked.
    db.run('DELETE FROM daily_missions');   // the earlier tests already finished this morning's mission
    db.run("DELETE FROM user_progress WHERE item_type = 'lesson' AND rowid = (SELECT max(rowid) FROM user_progress WHERE item_type = 'lesson' AND status = 'completed')");
    const m1 = (await as('GET', '/api/me/dashboard')).json().today.mission;
    const lesson = m1.find((m: any) => m.type === 'lesson' && !m.done);
    assert.ok(lesson, 'a lesson to read today');
    await as('POST', `/api/lessons/${lesson.ref}/complete`);
    const t = (await as('GET', '/api/me/dashboard')).json().today;
    assert.deepEqual(t.mission.map((m: any) => m.title), m1.map((m: any) => m.title));
    assert.equal(t.mission.find((m: any) => m.ref === lesson.ref).done, true);
    assert.ok(t.minutes_left < t.minutes_planned);
    // Training: ten questions of the objective, graded one by one, counted in the mastery.
    const tr = (await as('GET', '/api/objectives/1.4/train')).json();
    assert.ok(tr.questions.length > 0 && tr.questions.length <= 10 && tr.questions.every((q: any) => !('answer' in q)));
    assert.ok(tr.objective.text && tr.objective.modules.length > 0);
    const q = db.get('SELECT id, type, answer, extra FROM questions WHERE id = ?', tr.questions[0].id)!;
    const before = (await as('GET', '/api/objectives/1.4')).json();
    const r = (await as('POST', '/api/train/answer', { question_id: q.id, given: rightAnswer(q as any) })).json();
    assert.equal(r.correct, true);
    assert.ok(r.explanation !== undefined && r.answer);
    const after = (await as('GET', '/api/objectives/1.4')).json();
    assert.ok(after.answered >= before.answered && after.correct >= before.correct && after.pct !== null);
    assert.equal((await as('GET', '/api/objectives/nope/train')).statusCode, 404);
    // Chapter review.
    const rv = (await as('GET', '/api/modules/c04-sql/review')).json();
    assert.equal(rv.lessons.total, 20);
    assert.ok(rv.sql.total >= 50 && rv.sql.next_lesson);
    assert.ok(rv.key_points.length >= 5 && rv.key_points.every((k: string) => !k.startsWith('-')));
    assert.ok(rv.traps.length > 0 && rv.quiz.questions > 0 && rv.next.id);
    // Highlights.
    const h = (await as('POST', '/api/me/highlights', { lesson_id: 'c04-s05', quote: 'no natural order', prefix: 'A table has ', suffix: '. If', color: 'red' })).json().highlight;
    assert.equal(h.color, 'red');
    assert.equal((await as('PATCH', `/api/me/highlights/${h.id}`, { note: 'exam trap', color: 'green' })).json().highlight.note, 'exam trap');
    const list = (await as('GET', '/api/me/highlights?lesson=c04-s05')).json().highlights;
    assert.ok(list.some((x: any) => x.id === h.id && x.color === 'green' && x.module_id === 'c04-sql'));
    assert.equal((await as('POST', '/api/me/highlights', { lesson_id: 'nope', quote: 'x' })).statusCode, 404);
    const other = await login('admin@learndbt.dev', 'admin1234').catch(() => null);
    if (other) assert.equal((await other('PATCH', `/api/me/highlights/${h.id}`, { note: 'x' })).statusCode, 404, 'highlights are private');
    await as('DELETE', `/api/me/highlights/${h.id}`);
    assert.equal((await as('GET', '/api/me/highlights')).json().highlights.length, 0);
  });

  it('serves the course content in the language of the request (translations of content/i18n)', async () => {
    const fr = (await as('GET', '/api/lessons/c00-s01', undefined, { 'x-lang': 'fr' })).json();
    const en = (await as('GET', '/api/lessons/c00-s01')).json();
    assert.match(en.lesson.body_md, /^This book has one purpose/);
    assert.match(fr.lesson.body_md, /^Ce livre a un seul but/);
    assert.equal(fr.lesson.title, '0.1 Bienvenue');
    assert.ok(fr.translated && en.translated, 'chapter 0 exists in both languages');
    // The links and the code of the lesson are untouched.
    assert.ok(fr.lesson.body_md.includes('/app/lessons/c00-s07'));
    // A lesson that is not translated yet comes back as written, with a flag; a translated one differs from the source.
    const last = (await as('GET', '/api/lessons/c27-s01', undefined, { 'x-lang': 'fr' })).json();
    const lastEn = (await as('GET', '/api/lessons/c27-s01')).json();
    assert.equal(last.translated, last.lesson.body_md !== lastEn.lesson.body_md);
    // Quiz questions: options keep their order (the answer is an index), the text follows the language.
    const q = (await as('GET', '/api/quizzes/c00-quiz', undefined, { 'x-lang': 'fr' })).json();
    assert.match(q.questions[0].prompt, /Quelle version de dbt/);
    assert.deepEqual(q.questions[0].options.slice().sort(), ['Le moteur Fusion', 'dbt Core 1.11', 'dbt Core 1.12', 'dbt Core 1.7']);
    // Modules and plans.
    assert.equal((await as('GET', '/api/modules/c00-start-here', undefined, { 'x-lang': 'fr' })).json().module.title, 'Commencer ici');
  });

  it('serves the book mock exams as fixed lists of 65 questions, in book order', async () => {
    const exams = (await as('GET', '/api/mock-exams')).json().exams;
    const m1 = exams.find((e: any) => e.id === 'mock-1');
    assert.equal(m1.num_questions, 65);
    assert.equal(m1.time_limit_minutes, 120);
    assert.ok(!('question_ids' in m1), 'the fixed list is not sent with the catalogue');
    const id = (await as('POST', '/api/mock-exams/mock-1/attempts', { mode: 'exam' })).json().attempt_id;
    const a = (await as('GET', `/api/mock-attempts/${id}`)).json();
    assert.equal(a.questions.length, 65);
    assert.deepEqual(a.questions.slice(0, 3).map((q: any) => q.id), ['mock-1-q01', 'mock-1-q02', 'mock-1-q03']);
    assert.ok(new Set(a.questions.map((q: any) => q.type)).size >= 5, 'several exam formats');
  });

  it('serves the traps, glossary, cheat sheets and flashcards from the book', async () => {
    const as = await login('demo@learndbt.dev', 'demo1234');
    const t = (await as('GET', '/api/traps')).json();
    assert.equal(t.traps.filter((x: any) => x.kind === 'top').length, 145);
    assert.ok(t.traps.length > 300 && t.topics.length === 8);
    const glossary = (await as('GET', '/api/glossary')).json().terms;
    assert.ok(glossary.length > 300);
    assert.ok(glossary.every((t: any) => t.id && t.def?.en?.length > 20 && t.def?.fr?.length > 20), 'every term has a definition in English and in French');
    assert.ok(glossary.some((t: any) => t.en === 'INNER JOIN' && t.module?.startsWith('sb08') && t.def.fr), 'the SQL Bootcamp terms are in the glossary');
    const cicd = glossary.find((t: any) => t.en === 'CI/CD');
    assert.match(cicd.def.fr, /livraison continues/);
    assert.equal((await as('GET', '/api/cheatsheets')).json().sheets.length, 15);
    // Spaced repetition: new cards first, a known card moves up a box, a missed card goes back to box 1.
    let s = (await as('GET', '/api/flashcards?decks=traps')).json();
    assert.equal(s.cards.length, 15);
    assert.equal(s.counts.due, 0);
    const card = s.cards[0].id;
    let r = (await as('POST', '/api/flashcards/review', { card_id: card, knew: true })).json();
    assert.deepEqual([r.box, r.days], [2, 3]);
    r = (await as('POST', '/api/flashcards/review', { card_id: card, knew: false })).json();
    assert.deepEqual([r.box, r.days], [1, 1]);
    s = (await as('GET', '/api/flashcards?decks=traps')).json();
    assert.equal(s.counts.seen, 1);
    assert.ok(!s.cards.some((c: any) => c.id === card), 'a reviewed card is not due again today');
    assert.equal(s.cards.length, 14, 'at most 15 new cards a day');
    assert.equal((await as('POST', '/api/flashcards/review', { card_id: 'x', knew: true })).statusCode, 400);
    const terms = (await as('GET', '/api/flashcards?decks=terms')).json();
    assert.ok(terms.cards[0].front && terms.cards[0].back);
  });

  it('checks the SQL exercises of Chapter 4 (results computed in the browser)', async () => {
    const as = await login('demo@learndbt.dev', 'demo1234');
    const d = (await as('GET', '/api/sql')).json();
    const book = d.groups.filter((g: any) => !g.id.startsWith('sb'));
    assert.equal(book.length, 18, 'one practice lab per section of Chapter 4, plus the synthesis labs');
    assert.ok(d.exercises.filter((e: any) => !e.group.startsWith('sb')).length >= 50);
    // SQL Bootcamp: its labs are served per lesson, on its own tables.
    assert.ok(d.groups.length - book.length >= 80 && d.exercises.filter((e: any) => e.group.startsWith('sb')).length >= 120);
    const one = (await as('GET', '/api/sql?lesson=sb04-s03')).json();
    assert.equal(one.groups.length, 1);
    assert.ok(one.exercises.length >= 3 && one.exercises.every((e: any) => e.group === 'sb04-s03' && e.solution === undefined));
    assert.match((await as('GET', '/api/practice-db/bootcamp.sql')).body, /create table Sales\.Orders/);
    const tr = (await as('GET', '/api/tracks/sql-bootcamp')).json();
    assert.equal(tr.levels.length, 4);
    assert.equal(tr.levels.reduce((a: number, l: any) => a + l.chapters.length, 0), 38);
    assert.ok(tr.exercises.total >= 120 && tr.continue.lesson);
    assert.equal((await as('GET', '/api/tracks/nope')).statusCode, 404);
    assert.equal(d.exercises.filter((e: any) => e.group === 'synthesis').length, 3);
    assert.ok(d.exercises.every((e: any) => e.solution === undefined), 'no solution before solving');
    assert.match((await as('GET', '/api/practice-db/setup.sql')).body, /create schema if not exists jaffle_shop/);
    assert.match((await as('GET', '/api/practice-db/data/customers.csv')).body, /^id,first_name/);
    assert.equal((await as('GET', '/api/practice-db/../../../etc/passwd')).statusCode, 404);
    const sql = (id: string, code: string, columns: string[], rows: unknown[][]) => as('POST', `/api/sql/${id}/check`, { code, columns, rows });
    let r = (await sql('countries', 'select ...', ['country', 'n_customers'], [['France', '24'], ['Morocco', '31'], ['Spain', '20']])).json();
    assert.equal(r.ok, false);
    assert.match(r.message, /order/);
    assert.equal((await as('POST', '/api/sql/countries/solution')).statusCode, 403, 'solution only after two attempts');
    r = (await sql('countries', 'select ...', ['country', 'n'], [['Morocco', '31'], ['France', '24'], ['Spain', '20']])).json();
    assert.match(r.message, /column names/);
    assert.equal((await as('POST', '/api/sql/countries/solution')).statusCode, 200);
    r = (await sql('countries', 'select ...', ['country', 'n_customers'], [['Morocco', '31'], ['France', '24'], ['Spain', '20']])).json();
    assert.equal(r.ok, true);
    assert.match(r.solution, /having count/);
    r = (await sql('running-total', 'select', ['month', 'revenue', 'running_total'], [])).json();
    assert.match(r.message, /0 rows; 12 are expected/);
    r = (await sql('q4-between', "select count(*) from jaffle_shop.orders where order_date >= '2025-10-01' and order_date < '2026-01-01'", ['count_star()'], [['93']])).json();
    assert.match(r.message, /between/, 'the technique asked by the book is required');
    const after = (await as('GET', '/api/sql')).json().exercises.find((e: any) => e.id === 'countries');
    assert.ok(after.solved && after.solution);
  });

  it('isolates users from each other', async () => {
    const other = await login('admin@learndbt.dev', 'admin1234');
    const mine = db.get('SELECT id FROM mock_attempts ORDER BY id DESC LIMIT 1')!.id;
    assert.equal((await other('GET', `/api/mock-attempts/${mine}`)).statusCode, 404);
    const q = db.get('SELECT id FROM quiz_attempts ORDER BY id DESC LIMIT 1')!.id;
    assert.equal((await other('GET', `/api/quiz-attempts/${q}`)).statusCode, 404);
  });
});

describe('visits', () => {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
  const track = (payload: unknown, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/api/track', payload: payload as any, headers: { 'content-type': 'application/json', 'user-agent': UA, ...headers } });
  it('records a page view with a visitor cookie, a truncated IP and only the referrer host', async () => {
    const r = await track({ path: '/paths?utm=x', referrer: 'https://www.linkedin.com/feed/update/123?u=me' });
    assert.equal(r.statusCode, 204);
    const cookie = String(r.headers['set-cookie']).split(';')[0];
    assert.match(cookie, /^ldl_vid=[a-f0-9]{32}$/);
    const row = db.get('SELECT * FROM page_views ORDER BY id DESC LIMIT 1') as any;
    assert.equal(row.path, '/paths'); assert.equal(row.referrer, 'linkedin.com'); assert.equal(row.browser, 'Chrome'); assert.equal(row.os, 'Windows');
    assert.ok(!row.ip || /\.0$|::$/.test(row.ip), row.ip);
    // The same browser keeps its id; a reload within 10 s counts once.
    await track({ path: '/paths' }, { cookie }); await track({ path: '/demo' }, { cookie });
    assert.equal((db.get('SELECT COUNT(*) n FROM page_views WHERE visitor_id = ?', cookie.split('=')[1]) as any).n, 2);
  });
  it('finds the country of an IP address locally', async () => {
    const { countryOf } = await import('../src/services/visits.js');
    assert.equal(countryOf('8.8.8.8'), 'US'); assert.equal(countryOf('90.84.1.1'), 'FR'); assert.equal(countryOf('127.0.0.1'), null);
  });
  it('ignores bots, admin pages and bad paths', async () => {
    const n = () => (db.get('SELECT COUNT(*) n FROM page_views') as any).n;
    const before = n();
    await track({ path: '/' }, { 'user-agent': 'Googlebot/2.1' }); await track({ path: '/admin/learners' }); await track({ path: 'javascript:x' });
    assert.equal(n(), before);
  });
  it('shows visits to admins only, with the account of signed-in visitors', async () => {
    const learner = await login('demo@learndbt.dev', 'demo1234');
    await learner('POST', '/api/track', { path: '/app' }, { 'user-agent': UA });
    assert.equal((await learner('GET', '/api/admin/visits')).statusCode, 403);
    const admin = await login('admin@learndbt.dev', 'admin1234');
    const v = (await admin('GET', '/api/admin/visits?days=7')).json();
    assert.ok(v.totals.visitors >= 2 && v.totals.views >= 3);
    const demo = v.visitors.find((x: any) => x.user?.email === 'demo@learndbt.dev');
    assert.ok(demo, 'the signed-in learner is named');
    assert.equal(demo.user.name.length > 0, true); assert.equal(demo.visits, 1); assert.ok(demo.seconds >= 30);
    assert.equal(demo.landing.path, '/app');
    assert.ok(v.pages.some((p: any) => p.path === '/paths'));
    const path = (await admin('GET', `/api/admin/visits/${demo.id}`)).json();
    assert.equal(path.views[0].path, '/app');
    assert.equal((await admin('GET', '/api/admin/visits/not-an-id')).statusCode, 400);
  });
});

describe('admin', () => {
  it('is forbidden to learners', async () => {
    const as = await login('demo@learndbt.dev', 'demo1234');
    assert.equal((await as('GET', '/api/admin/modules')).statusCode, 403);
  });
  it('edits content with versioning and restores a version', async () => {
    const as = await login('admin@learndbt.dev', 'admin1234');
    // Names of Object methods are unknown entities, not a crash (Snyk: table name from the URL).
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) assert.equal((await as('GET', `/api/admin/${name}`)).statusCode, 404, name);
    const before = (await as('GET', '/api/admin/lessons/c01-s01')).json().item;
    let r = await as('PUT', '/api/admin/lessons/c01-s01', { title: 'Edited title' });
    assert.equal(r.json().item.title, 'Edited title');
    assert.equal(r.json().item.version, before.version + 1);
    const versions = (await as('GET', '/api/admin/lessons/c01-s01/versions')).json().versions;
    assert.equal(versions[0].snapshot.title, before.title);
    r = await as('POST', `/api/admin/lessons/c01-s01/versions/${versions[0].id}/restore`);
    assert.equal(r.json().item.title, before.title);
    // Relations: module skills
    r = await as('PUT', '/api/admin/modules/c02-command-line', { skills: ['unix', 'git'] });
    assert.deepEqual(r.json().item.skills.sort(), ['git', 'unix']);
    // Create + delete a certification objective
    r = await as('POST', '/api/admin/objectives', { id: '1.99', domain_id: 't1', text: 'New objective from the next guide', ord: 99 });
    assert.equal(r.statusCode, 200);
    assert.equal((await as('DELETE', '/api/admin/objectives/1.99')).statusCode, 200);
    assert.equal((await as('POST', '/api/admin/objectives', { id: '../bad', domain_id: 't1', text: 'x' })).statusCode, 400);
  });
});

describe('trainer role (E8)', () => {
  it('can follow learners but not edit content', async () => {
    const admin = await login('admin@learndbt.dev', 'admin1234');
    await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'coach@x.io', name: 'Coach', password: 'longenough', consent: true } });
    const coachId = db.get("SELECT id FROM users WHERE email = 'coach@x.io'")!.id;
    assert.equal((await admin('POST', '/api/admin/requests/approve', { user_ids: [coachId] })).statusCode, 200);
    assert.equal((await admin('PATCH', `/api/admin/users/${coachId}`, { role: 'trainer' })).statusCode, 200);
    assert.equal((await admin('PATCH', `/api/admin/users/${coachId}`, { role: 'superuser' })).statusCode, 400);
    const coach = await login('coach@x.io', 'longenough');
    assert.equal((await coach('GET', '/api/admin/users')).statusCode, 200);
    assert.equal((await coach('GET', '/api/admin/modules')).statusCode, 403);
    assert.equal((await coach('PATCH', `/api/admin/users/${coachId}`, { role: 'admin' })).statusCode, 403);
    const learnerId = db.get("SELECT id FROM users WHERE email = 'demo@learndbt.dev'")!.id;
    // Authorised, but the Workspace Service is not running in unit tests → 503, never 403.
    assert.equal((await coach('POST', `/api/admin/users/${learnerId}/workspace`)).statusCode, 503);
    const learner = await login('demo@learndbt.dev', 'demo1234');
    assert.equal((await learner('GET', '/api/admin/workspaces')).statusCode, 403);
    assert.equal((await learner('POST', `/api/admin/users/${coachId}/workspace`)).statusCode, 403);
  });
});

