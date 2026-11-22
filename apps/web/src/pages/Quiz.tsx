import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { post } from '../lib/api';
import { toast } from '../lib/auth';
import { celebrate } from '../components/Celebration';
import { useApi, useHeartbeat } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { isAnswered, Question, type Given } from '../components/Question';
import { Verdict } from '../components/Verdict';
import { ErrorBox, Eyebrow, Icon, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { t, tn } from '../i18n';

/**
 * Chapter quiz, one question at a time: you answer, you are corrected right away (with the explanation), a mistake goes
 * to the Error Notebook at once. You can show the answer, or skip and come back. At the end, a review before the result.
 */
export default function QuizPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: d, error } = useApi<any>(`/quizzes/${id}`);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Given>>({});
  const [fb, setFb] = useState<Record<string, any>>({});          // corrected questions
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(Date.now());
  useHeartbeat(`quiz:${id}`);
  useCrumbs([{ label: t('My learning plan'), to: '/app/plan' }, { label: d?.quiz.module_title ?? '…', to: d ? `/app/modules/${d.quiz.module_id}` : undefined }, { label: t('Quiz') }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const qs: any[] = d.questions;
  const q = qs[i];
  const done = (x: any) => !!fb[x.id];
  const left = qs.filter((x) => !done(x));
  const check = async (shown = false) => {
    if (busy) return;
    setBusy(true);
    try {
      const given = shown ? [] : (answers[q.id] ?? []);
      const r = await post(`/quizzes/${id}/check`, { question_id: q.id, given });
      setFb({ ...fb, [q.id]: r });
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  /** Questions not corrected yet, after the current one first (then from the start). */
  const others = [...qs.slice(i + 1), ...qs.slice(0, i)].filter((x) => !done(x));
  const goNext = () => { if (others.length) setI(qs.indexOf(others[0])); else setReview(true); };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await post(`/quizzes/${id}/attempts`, { responses: answers, checked: Object.keys(fb), duration_s: Math.round((Date.now() - started.current) / 1000) });
      celebrate(r.celebrations, r.achievements);
      nav(`/app/quiz-results/${r.attempt_id}`);
    } catch (e: any) { toast(e.message); setBusy(false); }
  };
  const right = Object.values(fb).filter((x: any) => x.correct).length;

  const head = (
    <div className="page-head">
      <div className="stack" style={{ gap: 6 }}>
        <Eyebrow tone="primary">{tx('Module quiz · pass mark {0}%', d.quiz.pass_score)}</Eyebrow>
        <h1 className="title-xl">{d.quiz.module_title ? tx('Quiz · {0}', d.quiz.module_title) : d.quiz.title}</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 720 }}>{tx('{0} questions in the formats of the real exam. You are corrected after each answer. Your mistakes go to your Error Notebook and come back in your reviews.', qs.length)}
          {d.attempts.length > 0 && <> {tx('Previous best: {0}% · {1} attempt(s)', Math.max(...d.attempts.map((a: any) => a.score_pct)), d.attempts.length)}</>}</p>
      </div>
    </div>
  );

  if (review) {
    return (
      <div className="page narrow">
        {head}
        <div className="card stack" style={{ padding: 28 }}>
          <h2 className="title-lg">{t('Review before you finish')}</h2>
          <p style={{ margin: 0 }}>{tx('You corrected {0} of {1} questions: {2} right.', qs.length - left.length, qs.length, right)}</p>
          {left.length > 0 && (
            <div className="stack" style={{ gap: 8 }}>
              <strong>{tx('Not answered ({0})', left.length)}</strong>
              <div className="row wrap" style={{ gap: 8 }}>{left.map((x) => <button key={x.id} className="btn btn-secondary btn-sm" onClick={() => { setReview(false); setI(qs.indexOf(x)); }}>{tx('Question {0}', qs.indexOf(x) + 1)}</button>)}</div>
              <p className="hint" style={{ margin: 0 }}>{t('A blank answer is always wrong. Choose your best guess: there is no penalty.')}</p>
            </div>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn btn-primary btn-lg" disabled={busy} onClick={submit}>{busy ? t('Submitting…') : t('See my result')}</button>
            <button className="btn btn-ghost" onClick={() => setReview(false)}>{t('Back to the questions')}</button>
          </div>
        </div>
      </div>
    );
  }

  const f = fb[q.id];
  const last = others.length === 0;
  return (
    <div className="page narrow">
      {head}
      <div className="row between wrap" style={{ margin: '4px 0 10px' }}>
        <h2 className="title-md" style={{ margin: 0 }}>{tx('Question {0}', i + 1)} <span className="muted" style={{ fontWeight: 400 }}>{tx('of {0}', qs.length)}</span></h2>
        <span className="hint">{tx('{0} corrected · {1} right', Object.keys(fb).length, right)}</span>
      </div>
      <div className="q-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 36px))', marginBottom: 16 }} role="group" aria-label={t('Questions')}>
        {qs.map((x, k) => (
          <button key={x.id} className={`${isAnswered(x, answers[x.id]) && !done(x) ? 'answered' : ''} ${done(x) ? (fb[x.id].correct ? 'right' : 'wrong') : ''} ${k === i ? 'current' : ''}`} onClick={() => setI(k)}
            aria-label={`${tx('Question {0}', k + 1)}${done(x) ? (fb[x.id].correct ? ', ' + t('correct') : ', ' + t('incorrect')) : ''}`} aria-current={k === i ? 'step' : undefined}>{k + 1}</button>
        ))}
      </div>
      <div className="card" style={{ padding: '8px 32px 28px' }}>
        <Question q={{ ...q, ...(f ? { answer: f.answer, blanks: f.blanks, explanation: f.explanation, correct: f.correct } : {}) }} index={i} value={answers[q.id] ?? []} review={!!f}
          onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />
        {f && (
          <Verdict correct={f.correct} notebookId={f.notebook_id}>
            <p className="verdict-link">{t('Review it in the course:')} <Link to={`/app/modules/${d.quiz.module_id}`}>{d.quiz.module_title}</Link></p>
          </Verdict>
        )}
        <div className="row wrap" style={{ marginTop: 18, gap: 10 }}>
          {!f ? (
            <>
              <button className="btn btn-primary" disabled={busy || !isAnswered(q, answers[q.id])} onClick={() => check(false)}><Icon name="check" size={15} /> {t('Check answer')}</button>
              <button className="btn btn-secondary" disabled={busy} onClick={() => check(true)}>{t('I do not know: show the answer')}</button>
              <div className="grow" />
              <button className="btn btn-ghost" disabled={others.length === 0} onClick={goNext}>{t('Skip for now')} <Icon name="arrow" size={15} /></button>
            </>
          ) : (
            <>
              <div className="grow" />
              <button className="btn btn-primary btn-lg" onClick={() => (last ? setReview(true) : goNext())}>{last ? t('Review and finish') : t('Next question')} <Icon name="arrow" size={16} /></button>
            </>
          )}
        </div>
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <Link to={`/app/modules/${d.quiz.module_id}`} className="btn btn-ghost">{t('Back to module')}</Link><div className="grow" />
        {left.length > 0 && Object.keys(fb).length > 0 && <button className="btn btn-ghost" onClick={() => setReview(true)}>{t('Finish now')} ({tn(left.length, '{0} left', '{0} left')})</button>}
      </div>
    </div>
  );
}
