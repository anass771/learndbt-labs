import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { post } from '../lib/api';
import { toast } from '../lib/auth';
import { celebrate } from '../components/Celebration';
import { useApi, useHeartbeat } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { isAnswered, Question, type Given } from '../components/Question';
import { ErrorBox, Eyebrow, Loading, Progress } from '../components/ui';
import { askConfirm } from '../components/Dialogs';

import { tx } from '../i18n/tx';
import { t, tn } from '../i18n';
export default function QuizPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: d, error } = useApi<any>(`/quizzes/${id}`);
  const [answers, setAnswers] = useState<Record<string, Given>>({});
  const [busy, setBusy] = useState(false);
  const started = useRef(Date.now());
  useHeartbeat(`quiz:${id}`);
  useCrumbs([{ label: t('My learning plan'), to: '/app/plan' }, { label: d?.quiz.module_title ?? '…', to: d ? `/app/modules/${d.quiz.module_id}` : undefined }, { label: t('Quiz') }]);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const answered = d.questions.filter((q: any) => isAnswered(q, answers[q.id])).length;
  const submit = async () => {
    if (answered < d.questions.length && !(await askConfirm({ title: t('Submit the quiz?'), message: tn(d.questions.length - answered, '{0} question is still unanswered. Unanswered questions count as wrong.', '{0} questions are still unanswered. Unanswered questions count as wrong.'), confirmLabel: t('Submit anyway'), cancelLabel: t('Keep answering') }))) return;
    setBusy(true);
    try {
      const r = await post(`/quizzes/${id}/attempts`, { responses: answers, duration_s: Math.round((Date.now() - started.current) / 1000) });
      celebrate(r.celebrations, r.achievements);
      nav(`/app/quiz-results/${r.attempt_id}`);
    } catch (e: any) { toast(e.message); setBusy(false); }
  };
  return (
    <div className="page narrow">
      <div className="page-head">
        <div className="stack" style={{ gap: 6 }}>
          <Eyebrow tone="primary">{tx('Module quiz · pass mark {0}%', d.quiz.pass_score)}</Eyebrow>
          <h1 className="title-xl">{d.quiz.title}</h1>
          {d.attempts.length > 0 && <span className="muted" style={{ fontSize: 13 }}>{tx('Previous best: {0}% · {1} attempt(s)', Math.max(...d.attempts.map((a: any) => a.score_pct)), d.attempts.length)}</span>}
        </div>
      </div>
      <div className="card" style={{ position: 'sticky', top: 'calc(var(--topbar-h) + 8px)', zIndex: 5, padding: '12px 20px', marginBottom: 16 }}>
        <div className="row"><span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{answered} / {d.questions.length}</span><div className="grow"><Progress value={(answered / d.questions.length) * 100} size="thin" label={t('Questions answered')} /></div>
          <button className="btn btn-primary btn-sm" disabled={busy || !answered} onClick={submit}>{busy ? t('Submitting…') : t('Submit answers')}</button></div>
      </div>
      <div className="card">
        {d.questions.map((q: any, i: number) => <Question key={q.id} q={q} index={i} value={answers[q.id] ?? []} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />)}
      </div>
      <div className="row" style={{ marginTop: 20 }}>
        <Link to={`/app/modules/${d.quiz.module_id}`} className="btn btn-ghost">{t('Back to module')}</Link><div className="grow" />
        <button className="btn btn-primary btn-lg" disabled={busy || !answered} onClick={submit}>{t('Submit answers')}</button>
      </div>
    </div>
  );
}
