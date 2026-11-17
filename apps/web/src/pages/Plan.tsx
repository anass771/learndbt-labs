import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtMinutes } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, Loading, Metric, pad2, Progress, StatusBadge, StatusIcon } from '../components/ui';
import { FeedbackForm } from '../components/Feedback';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
export default function Plan() {
  useCrumbs([{ label: t('My learning plan') }]);
  const { data: d, error, reload } = useApi<any>('/me/plan');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const all = d.phases.flatMap((p: any) => p.modules);
  const sqlCount = d.phases.filter((p: any) => p.phase >= 10).reduce((a: number, p: any) => a + p.modules.length, 0);
  return (
    <div className="page">
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 32, alignItems: 'end', marginBottom: 32 }}>
        <div className="stack" style={{ gap: 8 }}>
          <Eyebrow tone="primary">{tx('DBT Analytics Engineer · {0}', d.session.plan_name)}</Eyebrow>
          <h1 className="title-xl">{t('Your learning journey.')}</h1>
          <p className="lede" style={{ margin: 0 }}>{sqlCount === all.length
            ? t('{0} SQL Bootcamp modules, organised in {1} parts.', sqlCount, d.phases.length)
            : sqlCount ? t('{0} chapters of the dbt-bible and {1} SQL Bootcamp modules, organised in {2} parts.', all.length - sqlCount, sqlCount, d.phases.length)
            : t('{0} chapters of the dbt-bible, organised in {1} parts.', all.length, d.phases.length)} {t('Each chapter = its lessons, hands-on labs and a “Check yourself” quiz.')}</p>
        </div>
        <div className="row" style={{ gap: 40 }}>
          <Metric value={<>{d.pct}<small>%</small></>} label={t('Overall progress')} size="xl" />
          <div className="stack" style={{ gap: 4, fontSize: 13 }}>
            <span className="muted">{t('Remaining effort')}</span><strong>{fmtMinutes(d.remaining_minutes)}</strong>
            <span className="muted" style={{ marginTop: 6 }}>{t('Target date')}</span><strong>{d.session.target_date ? fmtDate(d.session.target_date) : t('Not set')}</strong>
          </div>
        </div>
      </div>
      <Progress value={d.pct} size="lg" label={t('Overall progress')} />

      <div style={{ marginTop: 16 }}>
        {d.phases.map((ph: any) => (
          <section className="phase" key={ph.phase} aria-labelledby={`phase-${ph.phase}`}>
            <div className="stack" style={{ gap: 6 }}>
              <span className="phase-num">{ph.phase >= 10 ? ph.code : tx('PART {0}', ph.code)}</span>
              <h2 className="phase-name" id={`phase-${ph.phase}`}>{t(ph.title)} {ph.phase >= 10 && <span className="badge outline" style={{ marginLeft: 6, verticalAlign: 3 }}>{t('Bonus')}</span>}</h2>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>{t(ph.description)}</p>
              <div className="row" style={{ marginTop: 8 }}><div className="grow"><Progress value={ph.pct} size="thin" tone={ph.status === 'completed' ? 'success' : undefined} label={t('Phase {0} progress', ph.code)} /></div><span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{ph.pct}%</span></div>
              <StatusBadge status={ph.status} />
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>{ph.skills.slice(0, 6).map((s: string) => <span key={s} className="badge outline">{s}</span>)}</div>
            </div>
            <div>
              {ph.modules.map((m: any) => (
                <Link to={`/app/modules/${m.id}`} key={m.id} className={`module-row ${m.status}`}>
                  <span className="m-num">{m.ord > 100 ? `S${pad2(m.ord - 100)}` : pad2(m.ord)}</span>
                  <StatusIcon status={m.status} />
                  <div style={{ minWidth: 0 }}>
                    <div className="m-title">{m.title}</div>
                    <div className="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {tx('{0}/{1} lessons · {2} · {3}', m.lessons.completed, m.lessons.total, m.labs.total ? `${m.labs.completed}/${m.labs.total} lab${m.labs.total > 1 ? 's' : ''}` : t('no lab'), m.quiz ? (m.quiz.passed ? t('quiz {0}%', m.quiz.best) : t('quiz pending')) : t('no quiz'))}
                    </div>
                  </div>
                  <Progress value={m.pct} size="thin" tone={m.status === 'completed' ? 'success' : undefined} label={t('{0} progress', m.title)} />
                  <span className="num muted" style={{ fontSize: 13, textAlign: 'right' }}>{m.status === 'locked' ? <span className="row" style={{ gap: 4, justifyContent: 'flex-end' }}><Icon name="lock" size={13} />{t('Locked')}</span> : `${m.pct}%`}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <div className="traj-target" style={{ marginLeft: 252 }}><Icon name="target" /><div><div className="eyebrow">{t('Target')}</div><strong>{t('Certification Ready')}</strong></div><Link to="/app/certification" className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }}>{t('Certification Center')}</Link></div>
      </div>
      <div style={{ marginTop: 32 }}><FeedbackForm /></div>
    </div>
  );
}
