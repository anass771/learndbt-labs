import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { post, fmtDate } from '../lib/api';
import { toast } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';

/** One mock exam: what it is, and the two ways to take it (exam mode / practice mode). */
export default function MockExamIntro() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, error } = useApi<any>('/mock-exams');
  const [busy, setBusy] = useState<string | null>(null);
  const e = data?.exams.find((x: any) => x.id === id);
  useCrumbs([{ label: t('Certification Center'), to: '/app/certification' }, { label: t('Mock exams'), to: '/app/mock-exams' }, { label: e?.title ?? '…' }]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  if (!e) return <ErrorBox error={{ message: t('Exam not found') }} />;
  const start = async (mode: 'exam' | 'practice') => {
    setBusy(mode);
    try { const r = await post(`/mock-exams/${e.id}/attempts`, { mode }); nav(`/app/mock-exams/attempt/${r.attempt_id}`); } catch (err: any) { toast(err.message); setBusy(null); }
  };
  const inProgress = e.attempts.find((a: any) => !a.submitted_at && Date.parse(a.deadline_at) > Date.now());
  const done = e.attempts.filter((a: any) => a.submitted_at);
  return (
    <div className="page narrow">
      <div className="stack" style={{ gap: 10, marginBottom: 22 }}>
        <Eyebrow tone="primary">{t('Mock exam')}</Eyebrow>
        <h1 className="title-xl">{e.title}</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 720 }}>{e.description}</p>
        <div className="row wrap" style={{ gap: 8 }}>
          <span className="badge outline">{tx('{0} questions', e.num_questions)}</span>
          <span className="badge outline">{tx('{0} minutes', e.time_limit_minutes)}</span>
          <span className="badge outline">{tx('Pass mark {0}%', e.pass_score)}</span>
          <span className="badge outline">{tx("The book's target: {0}%", 80)}</span>
        </div>
      </div>
      {inProgress && (
        <div className="alert info row" style={{ marginBottom: 18, gap: 12 }}>
          <span>{t('You have an attempt in progress.')}</span><div className="grow" />
          <Link className="btn btn-primary btn-sm" to={`/app/mock-exams/attempt/${inProgress.id}`}>{t('Resume attempt')}</Link>
        </div>
      )}
      <div className="grid g-2">
        <div className="card stack">
          <h2 className="title-md">{t('Exam mode')}</h2>
          <ul className="stack" style={{ gap: 8, flex: 1, paddingLeft: 18, margin: 0, listStyle: "disc" }}>
            <li>{tx('A {0}-minute timer. At 0, your answers are submitted.', e.time_limit_minutes)}</li>
            <li>{t('One question per screen. No feedback until the end.')}</li>
            <li>{t('Flag questions for review and come back to them with the question list.')}</li>
            <li>{t('DOMC: options come one at a time; an answered option cannot be changed. A question can end early.')}</li>
            <li>{t('Every answer and the time left are saved. If you close the page, the time keeps passing, like on the real exam: come back before the end, or your answers are submitted when the time is over.')}</li>
          </ul>
          <button className="btn btn-primary" disabled={!!busy} onClick={() => start('exam')}>{busy === 'exam' ? t('Preparing…') : t('Start in exam mode')}</button>
        </div>
        <div className="card stack">
          <h2 className="title-md">{t('Practice mode')}</h2>
          <ul className="stack" style={{ gap: 8, flex: 1, paddingLeft: 18, margin: 0, listStyle: "disc" }}>
            <li>{t('The same questions, with feedback and the explanation after each answer.')}</li>
            <li>{t('No time limit: the time you use is shown.')}</li>
            <li>{t('Mistakes go to your Error Notebook and your review queue.')}</li>
          </ul>
          <button className="btn btn-secondary" disabled={!!busy} onClick={() => start('practice')}>{busy === 'practice' ? t('Preparing…') : t('Start in practice mode')}</button>
        </div>
      </div>
      <p className="hint" style={{ marginTop: 18, maxWidth: 760 }}>{t('Tips from the book: read every DOMC stem twice, and never leave a question empty: a blank is always wrong. The book\'s multiple-select questions ask for two answers; the real exam can ask for two or three, and it tells you how many.')}</p>
      {done.length > 0 && (
        <div className="card stack" style={{ marginTop: 22 }}>
          <h2 className="title-md">{t('Your attempts')}</h2>
          {done.map((a: any) => (
            <Link key={a.id} to={`/app/mock-exams/results/${a.id}`} className="row between" style={{ fontSize: 14 }}>
              <span className="muted">{fmtDate(a.submitted_at)} · {a.mode === 'practice' ? t('Practice mode') : t('Exam mode')}</span>
              <strong className={a.score_pct >= e.pass_score ? 'text-success' : ''}>{a.score_pct}%</strong>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
