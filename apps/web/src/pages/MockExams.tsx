import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { post, fmtDate } from '../lib/api';
import { toast } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, Loading, PageHead } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
export default function MockExams() {
  useCrumbs([{ label: t('Certification Center'), to: '/app/certification' }, { label: t('Mock exams') }]);
  const { data, error } = useApi<any>('/mock-exams');
  const nav = useNavigate();
  const [mode, setMode] = useState<'exam' | 'practice'>('exam');
  const [busy, setBusy] = useState<string | null>(null);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const start = async (id: string) => {
    setBusy(id);
    try { const r = await post(`/mock-exams/${id}/attempts`, { mode }); nav(`/app/mock-exams/attempt/${r.attempt_id}`); } catch (e: any) { toast(e.message); setBusy(null); }
  };
  return (
    <div className="page">
      <PageHead eyebrow={t('Mock exams')} title={t('Rehearse under real conditions.')} lede={t('The book\'s three full mock exams (65 questions, 120 minutes, every exam format) and a quick drill drawn from the whole question bank. Exam mode is timed with no feedback; practice mode shows the explanations as you go.')} />
      <div className="row" style={{ marginBottom: 24 }} role="radiogroup" aria-label={t('Mode')}>
        <button role="radio" aria-checked={mode === 'exam'} className={`chip ${mode === 'exam' ? 'on' : ''}`} onClick={() => setMode('exam')}><Icon name="clock" size={14} /> {t('Exam mode — timed, no feedback')}</button>
        <button role="radio" aria-checked={mode === 'practice'} className={`chip ${mode === 'practice' ? 'on' : ''}`} onClick={() => setMode('practice')}><Icon name="bulb" size={14} /> {t('Practice mode — instant feedback')}</button>
      </div>
      <div className="grid g-3">
        {data.exams.map((e: any) => {
          const best = e.attempts.filter((a: any) => a.score_pct !== null).reduce((m: number | null, a: any) => (m === null || a.score_pct > m ? a.score_pct : m), null);
          const inProgress = e.attempts.find((a: any) => !a.submitted_at && Date.parse(a.deadline_at) > Date.now());
          return (
            <div className="card stack" key={e.id}>
              <div className="row between"><Eyebrow>{tx('{0} questions · {1} min', e.num_questions, e.time_limit_minutes)}</Eyebrow>{best !== null && <span className={`badge ${best >= e.pass_score ? 'success' : 'warning'}`}>{tx('Best {0}%', best)}</span>}</div>
              <h3 className="title-md">{e.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{e.description}</p>
              <div className="muted" style={{ fontSize: 13 }}>{tx('Pass mark {0}% · {1} attempt(s)', e.pass_score, e.attempts.filter((a: any) => a.submitted_at).length)}</div>
              <div className="grow" />
              {inProgress ? <Link className="btn btn-accent" to={`/app/mock-exams/attempt/${inProgress.id}`}>{t('Resume attempt')}</Link>
                : <button className="btn btn-primary" disabled={!!busy} onClick={() => start(e.id)}>{busy === e.id ? t('Preparing…') : t('Start in {0} mode', mode)}</button>}
              {e.attempts.filter((a: any) => a.submitted_at).slice(0, 3).map((a: any) => (
                <Link key={a.id} to={`/app/mock-exams/results/${a.id}`} className="row between" style={{ fontSize: 13 }}><span className="muted">{fmtDate(a.submitted_at)} · {a.mode}</span><strong className="num">{a.score_pct}%</strong></Link>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
