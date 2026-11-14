import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtMinutes } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, Loading, Metric, pad2, Progress, StatusBadge, StatusIcon } from '../components/ui';
import { FeedbackForm } from '../components/Feedback';

export default function Plan() {
  useCrumbs([{ label: 'My learning plan' }]);
  const { data: d, error, reload } = useApi<any>('/me/plan');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const all = d.phases.flatMap((p: any) => p.modules);
  const sqlCount = d.phases.filter((p: any) => p.phase >= 10).reduce((a: number, p: any) => a + p.modules.length, 0);
  return (
    <div className="page">
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 32, alignItems: 'end', marginBottom: 32 }}>
        <div className="stack" style={{ gap: 8 }}>
          <Eyebrow tone="primary">DBT Analytics Engineer · {d.session.plan_name}</Eyebrow>
          <h1 className="title-xl">Your learning journey.</h1>
          <p className="lede" style={{ margin: 0 }}>{sqlCount === all.length ? <>{sqlCount} SQL Bootcamp modules, organised in {d.phases.length} parts.</> : sqlCount ? <>{all.length - sqlCount} chapters of the dbt-bible and {sqlCount} SQL Bootcamp modules, organised in {d.phases.length} parts.</> : <>{all.length} chapters of the dbt-bible, organised in {d.phases.length} parts.</>} Each chapter = its lessons, hands-on labs and a “Check yourself” quiz.</p>
        </div>
        <div className="row" style={{ gap: 40 }}>
          <Metric value={<>{d.pct}<small>%</small></>} label="Overall progress" size="xl" />
          <div className="stack" style={{ gap: 4, fontSize: 13 }}>
            <span className="muted">Remaining effort</span><strong>{fmtMinutes(d.remaining_minutes)}</strong>
            <span className="muted" style={{ marginTop: 6 }}>Target date</span><strong>{d.session.target_date ? fmtDate(d.session.target_date) : 'Not set'}</strong>
          </div>
        </div>
      </div>
      <Progress value={d.pct} size="lg" label="Overall progress" />

      <div style={{ marginTop: 16 }}>
        {d.phases.map((ph: any) => (
          <section className="phase" key={ph.phase} aria-labelledby={`phase-${ph.phase}`}>
            <div className="stack" style={{ gap: 6 }}>
              <span className="phase-num">{ph.phase >= 10 ? ph.code : `PART ${ph.code}`}</span>
              <h2 className="phase-name" id={`phase-${ph.phase}`}>{ph.title}</h2>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>{ph.description}</p>
              <div className="row" style={{ marginTop: 8 }}><div className="grow"><Progress value={ph.pct} size="thin" tone={ph.status === 'completed' ? 'success' : undefined} label={`Phase ${ph.code} progress`} /></div><span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{ph.pct}%</span></div>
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
                      {m.lessons.completed}/{m.lessons.total} lessons · {m.labs.total ? `${m.labs.completed}/${m.labs.total} lab${m.labs.total > 1 ? 's' : ''}` : 'no lab'} · {m.quiz ? (m.quiz.passed ? `quiz ${m.quiz.best}%` : 'quiz pending') : 'no quiz'}
                    </div>
                  </div>
                  <Progress value={m.pct} size="thin" tone={m.status === 'completed' ? 'success' : undefined} label={`${m.title} progress`} />
                  <span className="num muted" style={{ fontSize: 13, textAlign: 'right' }}>{m.status === 'locked' ? <span className="row" style={{ gap: 4, justifyContent: 'flex-end' }}><Icon name="lock" size={13} />Locked</span> : `${m.pct}%`}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
        <div className="traj-target" style={{ marginLeft: 252 }}><Icon name="target" /><div><div className="eyebrow">Target</div><strong>Certification Ready</strong></div><Link to="/app/certification" className="btn btn-sm btn-secondary" style={{ marginLeft: 'auto' }}>Certification Center</Link></div>
      </div>
      <div style={{ marginTop: 32 }}><FeedbackForm /></div>
    </div>
  );
}
