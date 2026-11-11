import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BadgeMedal, toastBadges, tr, useLocale } from '../components/Badge';
import { FeedbackForm } from '../components/Feedback';
import { useApi } from '../lib/hooks';
import { fmtDate, fmtMinutes, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Eyebrow, Icon, LinkButton, Loading, Metric, Progress, Ring, Segments, SkillBars, StatusIcon } from '../components/ui';

export default function Dashboard() {
  useCrumbs([{ label: 'Dashboard' }]);
  const { user } = useAuth();
  const { data: d, error, reload } = useApi<any>('/me/dashboard');
  const lc = useLocale();
  useEffect(() => { if (d?.new_badges?.length) toastBadges(d.new_badges, lc); }, [d, lc]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const p = d.progress;
  const ns = d.next_step;
  const nsLink = ns ? (ns.type === 'lesson' ? `/app/lessons/${ns.id}` : ns.type === 'lab' ? `/app/labs/${ns.id}` : `/app/quiz/${ns.id}`) : '/app/certification';
  const statusTone = d.readiness.score >= 80 ? 'var(--success)' : d.readiness.score >= 60 ? 'var(--brand-primary)' : 'var(--brand-accent)';

  return (
    <div className="page">
      {/* Header — du brief-style synthesis: where you are, what's next, how ready you are */}
      <section className="card ink" style={{ padding: 32, marginBottom: 24 }}>
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1.4fr) repeat(2, minmax(0,1fr))', gap: 32, alignItems: 'end' }}>
          <div className="stack" style={{ gap: 10 }}>
            <span className="eyebrow">Welcome back, {user?.name}</span>
            <h1 className="title-xl">{d.session.plan_name} Learning Path</h1>
            <div className="row" style={{ gap: 14 }}><div className="grow"><Progress value={p.pct} size="lg" label="Path progress" /></div><strong className="num" style={{ fontSize: 20 }}>{p.pct}%</strong></div>
            <span className="muted" style={{ fontSize: 13 }}>{p.pct}% completed · started {fmtDate(d.session.started_at)}{d.session.target_date ? ` · target ${fmtDate(d.session.target_date)}` : ''}</span>
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Next milestone</span>
            <strong style={{ fontSize: 18, lineHeight: 1.3 }}>{d.next_milestone?.title ?? 'All modules completed'}</strong>
            {d.current_module && <span className="muted" style={{ fontSize: 13 }}>{d.current_module.pct}% of this module done</span>}
          </div>
          <div className="stack" style={{ gap: 6 }}>
            <span className="eyebrow">Certification readiness</span>
            <div className="metric" style={{ color: '#fff' }}>{d.readiness.score}<small style={{ color: 'rgba(255,255,255,.6)' }}>%</small></div>
            <span className="muted" style={{ fontSize: 13 }}>{d.readiness.status}</span>
          </div>
        </div>
      </section>
      {d.feedback?.eligible && !d.feedback.feedback && <div style={{ marginBottom: 24 }}><FeedbackForm compact /></div>}

      <div className="grid g-main">
        <div className="stack-lg">
          {/* Next step — the single most important action */}
          <section className="card accent-edge">
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <div className="stack" style={{ gap: 6 }}>
                <Eyebrow tone="accent" dot>Next step</Eyebrow>
                <h2 className="title-lg">{ns?.title ?? 'Prepare your certification'}</h2>
                <p className="muted" style={{ margin: 0 }}>{ns?.description ?? 'Take a mock exam to measure your readiness.'}</p>
                <div className="row muted" style={{ fontSize: 13, marginTop: 4 }}>
                  {ns && <span className="badge outline">{ns.type === 'lab' ? 'Lab' : ns.type === 'quiz' ? 'Quiz' : 'Lesson'}</span>}
                  {ns && <span className="row" style={{ gap: 6 }}><Icon name="clock" size={15} /> Estimated time: {fmtMinutes(ns.minutes)}</span>}
                </div>
              </div>
              <LinkButton to={nsLink} variant="accent" size="lg" icon="arrow">Continue learning</LinkButton>
            </div>
          </section>

          {/* Learning progress */}
          <section className="card">
            <div className="card-head"><Eyebrow>Your learning progress</Eyebrow><Link to="/app/plan" className="btn btn-ghost btn-sm">View plan <Icon name="arrow" size={14} /></Link></div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 16, marginBottom: 14 }}>
              <Metric value={<>{p.modules_completed}<small> / {p.modules_total}</small></>} label="Modules completed" />
              <div className="grow" />
              <strong className="num" style={{ fontSize: 22 }}>{p.pct}%</strong>
            </div>
            <Segments total={p.modules_total} done={p.modules_completed} current={d.current_module ? 1 : 0} />
            <div className="grid g-4" style={{ marginTop: 24 }}>
              <div><div className="metric md">{p.labs_completed}<small>/{p.labs_total}</small></div><div className="metric-label">Labs completed</div></div>
              <div><div className="metric md">{d.stats.quizzes_taken}</div><div className="metric-label">Quizzes taken</div></div>
              <div><div className="metric md">{fmtMinutes(d.stats.learning_minutes)}</div><div className="metric-label">Learning time</div></div>
              <div><div style={{ fontSize: 15, fontWeight: 650, lineHeight: 1.35, color: 'var(--brand-ink)' }}>{d.stats.last_activity?.label ?? '—'}</div><div className="metric-label">Last activity · {timeAgo(d.stats.last_activity?.created_at)}</div></div>
            </div>
          </section>

          {/* Trajectory */}
          <section className="card">
            <div className="card-head"><Eyebrow>Your trajectory</Eyebrow><span className="muted" style={{ fontSize: 13 }}>Target: certification ready</span></div>
            <div className="phase-rail">
              {d.trajectory.map((ph: any) => (
                <Link key={ph.phase} to="/app/plan" className={`phase-cell ${ph.status}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <div className="p-code">PHASE {ph.code}</div>
                  <div className="p-title">{ph.title.toUpperCase()}</div>
                  <Progress value={ph.pct} size="thin" tone={ph.status === 'completed' ? 'success' : undefined} />
                  <div className="row between" style={{ marginTop: 6, fontSize: 12 }}><span className="muted">{ph.status === 'completed' ? 'Completed' : ph.status === 'in_progress' ? 'In progress' : ph.status === 'locked' ? 'Locked' : 'Upcoming'}</span><span className="num" style={{ fontWeight: 650 }}>{ph.pct}%</span></div>
                </Link>
              ))}
            </div>
          </section>

          {/* Performance */}
          <section className="card">
            <div className="card-head"><Eyebrow>Performance</Eyebrow><span className="muted" style={{ fontSize: 13 }}>Average score <strong className="num" style={{ color: 'var(--text)' }}>{d.stats.average_score ?? '—'}{d.stats.average_score !== null && '%'}</strong></span></div>
            {d.stats.recent_scores.length ? (
              <table className="table"><thead><tr><th>Quiz</th><th>Date</th><th style={{ textAlign: 'right' }}>Score</th></tr></thead>
                <tbody>{d.stats.recent_scores.map((s: any, i: number) => (
                  <tr key={i}><td>{s.title}</td><td className="muted">{fmtDate(s.submitted_at)}</td><td style={{ textAlign: 'right' }}><span className={`badge ${s.score_pct >= 70 ? 'success' : 'warning'}`}>{s.score_pct}%</span></td></tr>
                ))}</tbody></table>
            ) : <p className="muted" style={{ margin: 0 }}>No quiz yet — your scores will appear here.</p>}
          </section>
        </div>

        <div className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow>Current session</Eyebrow><span className="badge success"><span className="dot" style={{ width: 6, height: 6, borderRadius: 9, background: 'currentColor' }} /> Active</span></div>
            <dl className="kv">
              <dt>Current plan</dt><dd>{d.session.plan_name}</dd>
              <dt>Current module</dt><dd>{d.current_module ? <Link to={`/app/modules/${d.current_module.id}`}>{d.current_module.title}</Link> : '—'}</dd>
              <dt>Current lab</dt><dd>{d.current_lab ? <Link to={`/app/labs/${d.current_lab.id}`}>{d.current_lab.title}</Link> : '—'}</dd>
              <dt>Progress</dt><dd className="num">{p.pct}%</dd>
            </dl>
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>Quick actions</Eyebrow></div>
            <div className="grid g-2" style={{ gap: 8 }}>
              <Link className="btn btn-secondary" to={nsLink}><Icon name="play" size={15} /> Resume</Link>
              <Link className="btn btn-secondary" to="/app/workspace"><Icon name="code" size={15} /> Open VS Code</Link>
              <Link className="btn btn-secondary" to={d.current_lab ? `/app/labs/${d.current_lab.id}` : '/app/labs'}><Icon name="lab" size={15} /> Continue lab</Link>
              <Link className="btn btn-secondary" to="/app/errors"><Icon name="refresh" size={15} /> Redo a quiz</Link>
              <Link className="btn btn-secondary" to="/app/mock-exams" style={{ gridColumn: 'span 2' }}><Icon name="exam" size={15} /> Launch a mock exam</Link>
            </div>
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>Skills overview</Eyebrow><Link to="/app/profile" className="btn btn-ghost btn-sm">All</Link></div>
            <SkillBars skills={d.skills.filter((s: any) => s.mastery !== null).length ? d.skills : d.skills.slice(0, 6)} limit={7} />
            {!d.skills.some((s: any) => s.mastery !== null) && <p className="hint" style={{ marginTop: 8 }}>Mastery appears after your first quizzes and labs.</p>}
          </section>

          <section className="card">
            <div className="card-head"><Eyebrow>Readiness</Eyebrow><Link to="/app/certification" className="btn btn-ghost btn-sm">Details</Link></div>
            <div className="row" style={{ gap: 20 }}>
              <Ring value={d.readiness.score} size={104} color={statusTone}><div className="num" style={{ fontSize: 24, fontWeight: 700 }}>{d.readiness.score}%</div></Ring>
              <div className="stack" style={{ gap: 4 }}><strong>{d.readiness.status}</strong><span className="muted" style={{ fontSize: 13 }}>{d.recommendations.summary}</span></div>
            </div>
          </section>

          {d.recommendations.items.length > 0 && (
            <section className="card">
              <div className="card-head"><Eyebrow>Recommended for you</Eyebrow></div>
              <ul className="list-plain">{d.recommendations.items.map((r: any, i: number) => (
                <li key={i}><Link to={r.link} style={{ fontWeight: 600 }}>{r.title}</Link><div className="muted" style={{ fontSize: 13 }}>{r.detail}</div></li>
              ))}</ul>
            </section>
          )}

          <section className="card">
            <div className="card-head"><Eyebrow>Badges</Eyebrow><Link to="/app/badges" className="hint">{d.achievements.filter((a: any) => a.earned_at).length}/{d.achievements.length} · {lc === 'fr' ? 'Tout voir' : 'See all'} →</Link></div>
            {d.achievements.some((a: any) => a.earned_at) ? (
              <div className="badge-strip">{d.achievements.filter((a: any) => a.earned_at).sort((a: any, b: any) => (b.earned_at > a.earned_at ? 1 : -1)).slice(0, 8).map((a: any) => (
                <Link key={a.id} to="/app/badges" title={tr(a.title, lc)} aria-label={tr(a.title, lc)}><BadgeMedal badge={a} size={44} /></Link>
              ))}</div>
            ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{lc === 'fr' ? 'Terminez votre première leçon pour obtenir votre premier badge.' : 'Finish your first lesson to earn your first badge.'}</p>}
          </section>
          <StatusLegend />
        </div>
      </div>
    </div>
  );
}

function StatusLegend() {
  return (
    <div className="row wrap muted" style={{ fontSize: 12, gap: 14 }} aria-label="Status legend">
      {[['completed', 'Completed'], ['in_progress', 'In progress'], ['available', 'Upcoming'], ['locked', 'Locked']].map(([s, l]) => <span key={s} className="row" style={{ gap: 6 }}><StatusIcon status={s} small />{l}</span>)}
    </div>
  );
}
