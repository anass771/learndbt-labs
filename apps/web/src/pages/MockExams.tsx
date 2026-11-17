import { Link } from 'react-router-dom';
import { fmtDate } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, Loading, PageHead } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
export default function MockExams() {
  useCrumbs([{ label: t('Certification Center'), to: '/app/certification' }, { label: t('Mock exams') }]);
  const { data, error } = useApi<any>('/mock-exams');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  return (
    <div className="page">
      <PageHead eyebrow={t('Mock exams')} title={t('Rehearse under real conditions.')} lede={t('The book\'s three full mock exams (65 questions, 120 minutes, every exam format) and a quick drill drawn from the whole question bank. Exam mode is timed with no feedback; practice mode shows the explanations as you go.')} />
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
                : <Link className="btn btn-primary" to={`/app/mock-exams/${e.id}`}>{t('Open this exam')}</Link>}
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
