import { useState } from 'react';
import { Link } from 'react-router-dom';
import { put, fmtDate } from '../lib/api';
import { toast } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, LinkButton, Loading, Progress, Ring, StatusIcon } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
const STATUSES = [t('Not Ready'), t('Developing'), t('Almost Ready'), t('Ready for Certification')];

export default function Certification() {
  useCrumbs([{ label: t('Certification Center') }]);
  const { data: d, error, reload } = useApi<any>('/certification');
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState('');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const tone = d.score >= 80 ? 'var(--success)' : d.score >= 60 ? 'var(--brand-primary)' : 'var(--brand-accent)';
  const days = d.target_date ? Math.ceil((Date.parse(d.target_date) - Date.now()) / 86400_000) : null;
  const saveDate = async () => { await put('/certification/target', { target_date: date || null }); setEditing(false); toast(t('Target date saved')); reload(); };
  const comps = [[t('Training progress'), d.components.training, '25%'], [t('Quiz results'), d.components.quizzes, '25%'], [t('Labs completed'), d.components.labs, '15%'], [t('Mock exams'), d.components.mock_exams, '30%'], [t('Regularity (14 days)'), d.components.regularity, '5%']];

  return (
    <div className="page">
      <div className="grid g-main" style={{ marginBottom: 24 }}>
        <section className="card ink" style={{ padding: 32 }}>
          <span className="eyebrow">{t('DBT Analytics Engineer · Certification readiness')}</span>
          <div className="row" style={{ gap: 36, marginTop: 20, alignItems: 'center' }}>
            <div className="metric xl">{d.score}<small>%</small></div>
            <div className="stack grow" style={{ gap: 10 }}>
              <strong style={{ fontSize: 22 }}>{t(d.status)}</strong>
              <div className="row" style={{ gap: 4 }}>{STATUSES.map((s) => <span key={s} style={{ flex: 1, height: 6, borderRadius: 3, background: STATUSES.indexOf(s) <= STATUSES.indexOf(d.status) ? 'var(--hero-text)' : 'var(--hero-track)' }} title={s} />)}</div>
              <div className="row between muted" style={{ fontSize: 11 }}>{STATUSES.map((s) => <span key={s}>{s}</span>)}</div>
            </div>
          </div>
          <p className="muted" style={{ margin: '24px 0 0', fontSize: 15 }}>{d.recommendations.summary}</p>
        </section>
        <section className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}><Eyebrow>{t('Target date')}</Eyebrow>{!editing && <button className="btn btn-ghost btn-sm" onClick={() => { setDate(d.target_date ?? ''); setEditing(true); }}>{t('Edit')}</button>}</div>
          {editing ? (
            <div className="row"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t('Target certification date')} /><button className="btn btn-primary btn-sm" onClick={saveDate}>{t('Save')}</button></div>
          ) : d.target_date ? (
            <div><div className="metric md">{days! >= 0 ? days : 0}<small> {t('days')}</small></div><div className="metric-label">{tx('until {0}', fmtDate(d.target_date))}</div></div>
          ) : <p className="muted" style={{ margin: 0 }}>{t('No target date — set one to pace your preparation.')}</p>}
          <hr className="divider" style={{ margin: '8px 0' }} />
          <Eyebrow>{t('Score composition')}</Eyebrow>
          {comps.map(([l, v, w]) => (
            <div key={l as string}><div className="row between" style={{ fontSize: 13 }}><span>{l} <span className="subtle">· {w}</span></span><strong className="num">{v}%</strong></div><Progress value={v as number} size="thin" /></div>
          ))}
        </section>
      </div>

      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Progress by exam domain')}</Eyebrow><span className="hint">{tx('Guide version {0}', d.guide_version)}</span></div>
            {d.domains.map((dm: any) => (
              <details key={dm.id} style={{ borderTop: '1px solid var(--border)', padding: '12px 0' }}>
                <summary style={{ cursor: 'pointer', listStyle: 'none' }}>
                  <div className="row" style={{ gap: 14 }}>
                    <span className="phase-num" style={{ width: 28 }}>{dm.code}</span>
                    <div className="grow"><div style={{ fontWeight: 620, fontSize: 14 }}>{dm.name}</div><Progress value={dm.pct} size="thin" tone={dm.pct >= 80 ? 'success' : dm.accuracy !== null && dm.accuracy < 65 ? 'accent' : undefined} /></div>
                    <span className="badge outline">{dm.weight}%</span>
                    <strong className="num" style={{ width: 44, textAlign: 'right' }}>{dm.pct}%</strong>
                  </div>
                </summary>
                <div style={{ padding: '12px 0 4px 42px' }}>
                  <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>{tx('Answer accuracy: {0}', dm.accuracy === null ? t('no answers yet') : t('{0}% on {1} question(s)', dm.accuracy, dm.answered))}</div>
                  <ul className="check-list">{dm.objectives.map((o: any) => <li key={o.id} style={{ fontSize: 13 }}><span className="mono subtle">{o.id}</span>{o.text}</li>)}</ul>
                </div>
              </details>
            ))}
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>{t('Mock exam results')}</Eyebrow><LinkButton to="/app/mock-exams" size="sm" variant="secondary">{t('Mock exams')}</LinkButton></div>
            {d.mocks.length ? (
              <table className="table"><thead><tr><th>{t('Exam')}</th><th>{t('Mode')}</th><th>{t('Date')}</th><th style={{ textAlign: 'right' }}>{t('Score')}</th></tr></thead>
                <tbody>{d.mocks.slice(0, 8).map((m: any) => (
                  <tr key={m.id}><td><Link to={`/app/mock-exams/results/${m.id}`}>{m.title}</Link></td><td><span className="badge outline">{m.mode}</span></td><td className="muted">{fmtDate(m.submitted_at)}</td><td style={{ textAlign: 'right' }}><span className={`badge ${m.passed ? 'success' : 'warning'}`}>{m.score_pct}%</span></td></tr>
                ))}</tbody></table>
            ) : <p className="muted" style={{ margin: 0 }}>{t('No mock exam yet. Mock exams weigh 30% of your readiness.')}</p>}
          </section>
        </div>

        <aside className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Your trajectory')}</Eyebrow></div>
            <div className="trajectory">
              {d.trajectory.map((t: any) => (
                <Link key={t.id} to={`/app/modules/${t.id}`} className={`traj-step ${t.status}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <StatusIcon status={t.status} small /><span className="t-title">{t.title}</span><span className="num subtle" style={{ fontSize: 12 }}>{t.pct}%</span>
                </Link>
              ))}
              <div className={`traj-step ${d.mocks.some((m: any) => m.passed && m.mode === 'exam') ? 'completed' : 'available'}`}><StatusIcon status={d.mocks.some((m: any) => m.passed && m.mode === 'exam') ? 'completed' : 'available'} small /><span className="t-title">{t('Mock Exam')}</span><span /></div>
            </div>
            <div className="traj-target"><Icon name="target" /><div><div className="eyebrow">{t('Target')}</div><strong>{t('Certification Ready')}</strong></div><div className="grow" /><Ring value={d.score} size={44} stroke={5} color={tone} /></div>
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow tone="accent">{t('Weak points')}</Eyebrow></div>
            {d.weak_domains.length ? <ul className="list-plain">{d.weak_domains.map((w: any) => <li key={w.id} className="row between"><span>{w.name}</span><span className="badge accent">{w.accuracy}%</span></li>)}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('No weak domain detected yet.')}</p>}
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>{t('Recommendations')}</Eyebrow></div>
            {d.recommendations.items.length ? <ul className="list-plain">{d.recommendations.items.map((r: any, i: number) => <li key={i}><Link to={r.link} style={{ fontWeight: 600 }}>{r.title}</Link><div className="muted" style={{ fontSize: 13 }}>{r.detail}</div></li>)}</ul>
              : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('Take quizzes and a first mock exam to get recommendations.')}</p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
