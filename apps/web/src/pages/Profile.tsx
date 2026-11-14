import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtMinutes, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, Loading, Metric, SkillBars } from '../components/ui';
import { BadgeMedal, tr, useLocale } from '../components/Badge';

import { t } from '../i18n';
function ScoreChart({ points }: { points: { day: string; score: number }[] }) {
  if (points.length < 2) return <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('Your score evolution appears after quizzes on two different days.')}</p>;
  const w = 520; const h = 140; const pad = 24;
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (points.length - 1);
  const y = (v: number) => h - pad - (v / 100) * (h - 2 * pad);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.score)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={t('Average quiz score per day')}>
      {[0, 50, 100].map((g) => <g key={g}><line x1={pad} x2={w - pad} y1={y(g)} y2={y(g)} stroke="var(--border)" /><text x={4} y={y(g) + 4} fontSize="10" fill="var(--text-subtle)">{g}</text></g>)}
      <path d={d} fill="none" stroke="var(--brand-primary)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.score)} r="3.5" fill="var(--surface)" stroke="var(--brand-primary)" strokeWidth="2"><title>{`${p.day}: ${p.score}%`}</title></circle>)}
    </svg>
  );
}

export default function Profile() {
  useCrumbs([{ label: t('Profile') }]);
  const { user } = useAuth();
  const { data: d, error } = useApi<any>('/me/profile');
  const notes = useApi<any>('/me/notes');
  const lc = useLocale();
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  return (
    <div className="page">
      <div className="row" style={{ gap: 20, marginBottom: 32 }}>
        <span className="avatar" style={{ width: 64, height: 64, fontSize: 24 }}>{user?.name[0]?.toUpperCase()}</span>
        <div className="stack" style={{ gap: 4 }}><Eyebrow tone="primary">{t('Profile')}</Eyebrow><h1 className="title-xl">{user?.name}</h1><span className="muted">{user?.email}</span></div>
      </div>
      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <div className="card"><Metric value={fmtMinutes(d.stats.learning_minutes)} label={t('Learning time')} size="md" /></div>
        <div className="card"><Metric value={d.stats.quizzes_taken} label={t('Quizzes taken')} size="md" /></div>
        <div className="card"><Metric value={d.stats.average_score ?? '—'} unit={d.stats.average_score !== null ? '%' : undefined} label={t('Average score')} size="md" /></div>
        <div className="card"><Metric value={d.achievements.filter((a: any) => a.earned_at).length} unit={`/ ${d.achievements.length}`} label={t('Badges')} size="md" /></div>
      </div>
      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card"><div className="card-head"><Eyebrow>{t('Skills overview')}</Eyebrow><span className="hint">{t('Quiz accuracy (60%) + labs (40%)')}</span></div><SkillBars skills={d.skills} /></section>
          <section className="card"><div className="card-head"><Eyebrow>{t('Score evolution')}</Eyebrow></div><ScoreChart points={d.score_history} /></section>
          <section className="card"><div className="card-head"><Eyebrow>{t('My notes')}</Eyebrow></div>
            {notes.data?.notes?.length ? <ul className="list-plain">{notes.data.notes.map((n: any) => (
              <li key={`${n.ref_type}-${n.ref_id}`}><Link to={n.ref_type === 'lab' ? `/app/labs/${n.ref_id}` : n.ref_type === 'lesson' ? `/app/lessons/${n.ref_id}` : `/app/modules/${n.ref_id}`} style={{ fontWeight: 600 }}>{n.title ?? n.ref_id}</Link><div className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{n.body.slice(0, 280)}</div></li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('Notes you take in lessons and labs are collected here.')}</p>}
          </section>
        </div>
        <aside className="stack-lg">
          <section className="card"><div className="card-head"><Eyebrow>{t('Badges')}</Eyebrow></div>
            <ul className="list-plain">{d.achievements.filter((a: any) => a.earned_at).map((a: any) => <li key={a.id} className="row"><BadgeMedal badge={a} size={36} /><div className="grow"><strong style={{ fontSize: 14 }}>{tr(a.title, lc)}</strong><div className="muted" style={{ fontSize: 12 }}>{tr(a.description, lc)}</div></div><span className="subtle" style={{ fontSize: 12 }}>{fmtDate(a.earned_at)}</span></li>)}</ul>
            <Link to="/app/badges" className="btn btn-secondary btn-sm btn-block" style={{ marginTop: 12 }}>{t('All my badges')}</Link>
          </section>
          <section className="card"><div className="card-head"><Eyebrow>{t('Recent activity')}</Eyebrow></div>
            {d.activity.length ? <ul className="list-plain">{d.activity.map((a: any, i: number) => <li key={i}><div>{a.label ?? a.kind}</div><div className="subtle" style={{ fontSize: 12 }}>{timeAgo(a.created_at)}</div></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>{t('No activity yet.')}</p>}
          </section>
          <section className="card"><div className="card-head"><Eyebrow>{t('Learning sessions')}</Eyebrow></div>
            <ul className="list-plain">{d.sessions.map((s: any) => <li key={s.id} className="row between"><span>{s.plan_name}</span><span className={`badge ${s.status === 'active' ? 'success' : ''}`}>{s.status} · {fmtDate(s.started_at)}</span></li>)}</ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
