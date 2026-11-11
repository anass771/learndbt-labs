import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { del, fmtDate, fmtMinutes, patch, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Modal } from '../../components/Modal';
import { Empty, ErrorBox, Eyebrow, Icon, Loading, Metric, PageHead, pad2, Progress, SkillBars, StatusBadge, StatusIcon } from '../../components/ui';
import { BadgeMedal } from '../../components/Badge';

const ago = (iso?: string | null) => {
  if (!iso) return 'never';
  const d = (Date.now() - Date.parse(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')) / 86400_000;
  return d < 1 ? 'today' : d < 2 ? 'yesterday' : `${Math.floor(d)} d ago`;
};
const STATUS_TONE: Record<string, string> = { active: 'success', suspended: 'error', rejected: 'error', pending: 'warning' };
export const AccountBadge = ({ status }: { status: string }) => <span className={`badge ${STATUS_TONE[status] ?? ''}`}>{status}</span>;

export function AdminLearners() {
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [params] = useSearchParams();
  const [cohort, setCohort] = useState(params.get('cohort') ?? '');
  const [role, setRole] = useState('');
  const qs = new URLSearchParams({ status, ...(cohort ? { cohort } : {}), ...(role ? { role } : {}), ...(search ? { search } : {}) }).toString();
  const { data, error } = useApi<any>(`/admin/learners?${qs}`);
  const cohorts = useApi<any>('/admin/cohorts');
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="page">
      <PageHead eyebrow="Learners" title="Follow every learner." lede="Progress, scores and activity of each account. Click a row for the full learner sheet." />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Search name, email, company…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select className="select" style={{ maxWidth: 170 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="active">Active</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option><option value="all">All statuses</option></select>
        <select className="select" style={{ maxWidth: 220 }} value={cohort} onChange={(e) => setCohort(e.target.value)} aria-label="Cohort"><option value="">All cohorts</option><option value="none">No cohort</option>{(cohorts.data?.cohorts ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="select" style={{ maxWidth: 160 }} value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="">All roles</option><option value="learner">Learners</option><option value="trainer">Trainers</option><option value="admin">Admins</option></select>
        <span className="muted" style={{ fontSize: 13 }}>{data ? `${data.learners.length} account(s)` : ''}</span>
      </div>
      <div className="card flush">
        {!data ? <Loading /> : data.learners.length ? (
          <table className="table">
            <thead><tr><th>Learner</th><th>Cohort · plan</th><th style={{ width: 170 }}>Progress</th><th>Readiness</th><th>Avg. score</th><th>Labs</th><th>Last activity</th><th>Status</th></tr></thead>
            <tbody>{data.learners.map((l: any) => (
              <tr key={l.id} className="clickable" onClick={() => nav(`/admin/learners/${l.id}`)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/admin/learners/${l.id}`); }}>
                <td><strong>{l.name}</strong>{l.role !== 'learner' && <span className="badge primary" style={{ marginLeft: 6 }}>{l.role}</span>}<div className="muted" style={{ fontSize: 12 }}>{l.email}{l.company ? ` · ${l.company}` : ''}</div></td>
                <td>{l.cohort ?? <span className="subtle">—</span>}<div className="muted" style={{ fontSize: 12 }}>{l.plan ?? 'no plan yet'}</div></td>
                <td><div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={l.pct} size="thin" tone={l.pct === 100 ? 'success' : undefined} /></div><span className="num" style={{ fontSize: 12, fontWeight: 650 }}>{l.pct}%</span></div><div className="subtle" style={{ fontSize: 11 }}>{l.modules_completed}/{l.modules_total} modules</div></td>
                <td className="num">{l.readiness != null ? `${l.readiness}%` : '—'}</td>
                <td className="num">{l.avg_score != null ? `${l.avg_score}%` : '—'}</td>
                <td className="num">{l.labs_completed}</td>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{ago(l.last_activity_at)}{l.at_risk && <span className="badge accent" style={{ marginLeft: 6 }}>at risk</span>}</td>
                <td><AccountBadge status={l.status} /></td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title="No learner matches these filters" icon="user" />}
      </div>
    </div>
  );
}

function TimeChart({ days }: { days: { day: string; minutes: number }[] }) {
  const map = new Map(days.map((d) => [d.day, d.minutes]));
  const series = Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.now() - (29 - i) * 86400_000).toISOString().slice(0, 10); return { day: d, m: map.get(d) ?? 0 }; });
  const max = Math.max(30, ...series.map((s) => s.m));
  return (
    <div role="img" aria-label="Learning minutes per day over the last 30 days" style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 90 }}>
      {series.map((s) => <div key={s.day} title={`${s.day}: ${s.m} min`} style={{ flex: 1, height: `${Math.max(2, (s.m / max) * 100)}%`, background: s.m ? 'var(--brand-primary)' : 'var(--bg-subtle)', borderRadius: 2 }} />)}
    </div>
  );
}

export function AdminLearnerDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user: me } = useAuth();
  const isAdmin = me?.role === 'admin';
  const { data: d, error, reload } = useApi<any>(`/admin/learners/${id}`);
  const catalog = useApi<any>('/catalog');
  const cohorts = useApi<any>('/admin/cohorts');
  const [dialog, setDialog] = useState<null | 'suspend' | 'delete'>(null);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const u = d.user;
  const change = async (body: Record<string, unknown>, label: string) => { try { await patch(`/admin/learners/${id}`, body); toast(label); reload(); } catch (e: any) { toast(e.message); } };
  const setStatus = async (status: string) => {
    try { await post(`/admin/learners/${id}/status`, { status, reason: reason || undefined }); toast(status === 'active' ? 'Account reactivated — email sent' : 'Account suspended — email sent'); setDialog(null); setReason(''); reload(); } catch (e: any) { toast(e.message); }
  };
  const openEnv = async () => {
    const tab = window.open('about:blank', '_blank');
    try { const r = await post(`/admin/users/${id}/workspace`); if (tab) { tab.opener = null; tab.location.href = r.url; } toast('Opening the environment (recorded in their activity)'); } catch (e: any) { tab?.close(); toast(e.message); }
  };
  const remove = async () => { try { await del(`/admin/learners/${id}`); toast('Account and data deleted'); nav('/admin/learners'); } catch (e: any) { toast(e.message); } };
  return (
    <div className="page">
      <Link to="/admin/learners" className="eyebrow" style={{ textDecoration: 'none' }}><Icon name="back" size={13} /> Learners</Link>
      <div className="page-head" style={{ marginTop: 10 }}>
        <div className="row" style={{ gap: 16 }}>
          <span className="avatar" style={{ width: 56, height: 56, fontSize: 22 }}>{u.name[0]}</span>
          <div className="stack" style={{ gap: 4 }}>
            <h1 className="title-xl">{u.name}</h1>
            <span className="muted">{u.email}{u.company ? ` · ${u.company}` : ''}{u.job_title ? ` · ${u.job_title}` : ''}</span>
            <div className="row wrap" style={{ gap: 6 }}><AccountBadge status={u.status} /><span className="badge outline">{u.role}</span>{u.cohort && <span className="badge primary">{u.cohort}</span>}<span className="badge outline">{u.locale?.toUpperCase()}</span></div>
          </div>
        </div>
        <div className="row wrap">
          {u.status === 'active' && <button className="btn btn-secondary" onClick={openEnv}><Icon name="code" size={15} /> Open VS Code</button>}
          {isAdmin && u.status === 'active' && u.id !== me?.id && <button className="btn btn-ghost" onClick={() => setDialog('suspend')}>Suspend</button>}
          {isAdmin && u.status === 'suspended' && <button className="btn btn-primary" onClick={() => setStatus('active')}>Reactivate</button>}
        </div>
      </div>

      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <div className="card"><Metric value={u.pct} unit="%" label={`Progress · ${u.modules_completed}/${u.modules_total} modules`} size="md" /></div>
        <div className="card"><Metric value={u.readiness ?? '—'} unit={u.readiness != null ? '%' : undefined} label={d.certification?.status ?? 'Certification readiness'} size="md" /></div>
        <div className="card"><Metric value={u.avg_score ?? '—'} unit={u.avg_score != null ? '%' : undefined} label={`Average quiz score · ${d.quizzes.length} attempts`} size="md" /></div>
        <div className="card"><Metric value={fmtMinutes(d.stats.learning_minutes)} label={`Learning time · last seen ${ago(u.last_activity_at)}`} size="md" /></div>
      </div>

      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card flush">
            <div style={{ padding: '20px 24px 8px' }} className="row between"><Eyebrow>Modules</Eyebrow><span className="hint">{d.session ? `${d.session.plan_name} · started ${fmtDate(d.session.started_at)}` : 'No plan chosen yet'}</span></div>
            {d.modules.map((m: any) => (
              <div key={m.id} className="row" style={{ padding: '10px 24px', borderTop: '1px solid var(--border)', gap: 12 }}>
                <span className="mono subtle" style={{ fontSize: 12, width: 22 }}>{pad2(m.ord)}</span><StatusIcon status={m.status} small />
                <span className="grow" style={{ fontSize: 14 }}>{m.title}</span>
                <span className="muted" style={{ fontSize: 12, width: 160 }}>{m.lessons.completed}/{m.lessons.total} lessons · {m.labs.completed}/{m.labs.total} labs{m.quiz?.best != null ? ` · quiz ${m.quiz.best}%` : ''}</span>
                <div style={{ width: 90 }}><Progress value={m.pct} size="thin" tone={m.pct === 100 ? 'success' : undefined} /></div>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Labs</Eyebrow></div>
            {d.labs.length ? <table className="table"><thead><tr><th>Lab</th><th>Steps</th><th>Attempts</th><th>Status</th><th>Completed</th></tr></thead>
              <tbody>{d.labs.map((l: any) => <tr key={l.lab_id}><td>{l.title}</td><td className="num">{l.steps_passed}/{l.steps_total}</td><td className="num">{l.attempts}</td><td><StatusBadge status={l.status} /></td><td className="muted">{fmtDate(l.completed_at)}</td></tr>)}</tbody></table>
              : <p className="muted" style={{ margin: 0 }}>No lab started yet.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Quizzes & mock exams</Eyebrow></div>
            {d.quizzes.length || d.mocks.length ? <table className="table"><thead><tr><th>Assessment</th><th>Score</th><th>Answers</th><th>Date</th></tr></thead>
              <tbody>
                {d.mocks.map((m: any) => <tr key={`m${m.id}`}><td><strong>{m.title}</strong> <span className="badge outline">{m.mode}</span></td><td><span className={`badge ${m.passed ? 'success' : 'warning'}`}>{m.score_pct}%</span></td><td>—</td><td className="muted">{fmtDate(m.submitted_at, true)}</td></tr>)}
                {d.quizzes.map((q: any) => <tr key={q.id}><td>{q.title}</td><td><span className={`badge ${q.passed ? 'success' : 'warning'}`}>{q.score_pct}%</span></td><td className="num">{q.correct}/{q.total}</td><td className="muted">{fmtDate(q.submitted_at, true)}</td></tr>)}
              </tbody></table> : <p className="muted" style={{ margin: 0 }}>No assessment taken yet.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Learning time — last 30 days</Eyebrow></div>
            <TimeChart days={d.time_by_day} />
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Recent activity</Eyebrow></div>
            {d.activity.length ? <ul className="list-plain">{d.activity.map((a: any, i: number) => <li key={i} className="row between"><span>{a.label ?? a.kind}</span><span className="subtle" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDate(a.created_at, true)}</span></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>No activity yet.</p>}
          </section>
        </div>

        <aside className="stack-lg">
          {isAdmin && (
            <section className="card stack">
              <Eyebrow>Settings</Eyebrow>
              <div className="field"><label htmlFor="ld-plan">Training plan</label>
                <select id="ld-plan" className="select" value={d.session?.plan_id ?? ''} onChange={(e) => e.target.value && change({ plan_id: e.target.value }, 'Plan changed (progress kept)')}>
                  {!d.session && <option value="">— none —</option>}
                  {(catalog.data?.plans ?? []).filter((p: any) => !p.is_custom).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  {d.session && !(catalog.data?.plans ?? []).some((p: any) => p.id === d.session.plan_id && !p.is_custom) && <option value={d.session.plan_id}>{d.session.plan_name}</option>}
                </select></div>
              <div className="field"><label htmlFor="ld-cohort">Cohort</label>
                <select id="ld-cohort" className="select" value={u.cohort_id ?? ''} onChange={(e) => change({ cohort_id: e.target.value ? Number(e.target.value) : null }, 'Cohort updated')}>
                  <option value="">No cohort</option>{(cohorts.data?.cohorts ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></div>
              <div className="field"><label htmlFor="ld-role">Role</label>
                <select id="ld-role" className="select" value={u.role} disabled={u.id === me?.id} onChange={(e) => change({ role: e.target.value }, 'Role updated')}>
                  <option value="learner">Learner</option><option value="trainer">Trainer</option><option value="admin">Admin</option>
                </select></div>
            </section>
          )}
          {d.certification && (
            <section className="card">
              <div className="card-head"><Eyebrow>Exam domains</Eyebrow></div>
              {d.certification.domains.map((dm: any) => <div key={dm.id} style={{ marginBottom: 8 }}><div className="row between" style={{ fontSize: 12.5 }}><span>{dm.code} · {dm.name}</span><strong className="num">{dm.pct}%</strong></div><Progress value={dm.pct} size="thin" /></div>)}
            </section>
          )}
          <section className="card"><div className="card-head"><Eyebrow>Skills</Eyebrow></div><SkillBars skills={d.skills} limit={8} /></section>
          <section className="card">
            <div className="card-head"><Eyebrow tone="accent">Weak points</Eyebrow><span className="hint">{d.errors.open} open · {d.errors.resolved} resolved</span></div>
            {d.errors.by_skill.length ? <ul className="list-plain">{d.errors.by_skill.map((e: any) => <li key={e.name} className="row between"><span>{e.name}</span><span>{e.open > 0 && <span className="badge accent">{e.open} open</span>} <span className="subtle num" style={{ fontSize: 12 }}>{e.n}×</span></span></li>)}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>No mistakes recorded.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Badges</Eyebrow><span className="hint">{d.badges.length} earned</span></div>
            {d.badges.length ? <div className="badge-strip">{d.badges.map((b: any) => <span key={b.id} title={`${b.title.en} — ${b.description.en}`}><BadgeMedal badge={b} size={38} /></span>)}</div> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>No badge yet.</p>}
          </section>
          {d.feedback && (
            <section className="card">
              <div className="card-head"><Eyebrow>Feedback on the training</Eyebrow><span className="hint">{fmtDate(d.feedback.updated_at)}</span></div>
              <div style={{ color: '#d99a00', fontSize: 18, letterSpacing: 2 }} aria-label={`${d.feedback.rating} out of 5`}>{'★★★★★'.slice(0, d.feedback.rating)}{'☆☆☆☆☆'.slice(0, 5 - d.feedback.rating)}</div>
              {d.feedback.comment && <p className="muted" style={{ margin: '8px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{d.feedback.comment}</p>}
            </section>
          )}
          <section className="card">
            <div className="card-head"><Eyebrow>Profile</Eyebrow></div>
            <dl className="kv"><dt>Registered</dt><dd>{fmtDate(u.created_at)}</dd><dt>Consent</dt><dd>{u.consent_at ? fmtDate(u.consent_at) : '—'}</dd><dt>Target date</dt><dd>{d.session?.target_date ? fmtDate(d.session.target_date) : '—'}</dd><dt>Level</dt><dd>{d.session?.starting_point?.level ?? '—'}</dd></dl>
            {u.motivation && <p className="muted" style={{ fontSize: 13, marginTop: 12 }}><em>“{u.motivation}”</em></p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>History</Eyebrow></div>
            {d.audit.length ? <ul className="list-plain">{d.audit.map((a: any, i: number) => <li key={i}><strong style={{ fontSize: 13 }}>{a.action.replace('account.', '').replace('_', ' ')}</strong><div className="subtle" style={{ fontSize: 12 }}>{a.actor_email ?? 'system'} · {fmtDate(a.created_at, true)}{a.details?.reason ? ` · ${a.details.reason}` : ''}</div></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>—</p>}
          </section>
          {isAdmin && u.id !== me?.id && (
            <section className="card stack">
              <Eyebrow>Data (GDPR)</Eyebrow>
              <a className="btn btn-secondary" href={`/api/admin/learners/${id}/export`} download>Export the learner's data</a>
              <button className="btn btn-danger" onClick={() => setDialog('delete')}>Delete account and data</button>
            </section>
          )}
        </aside>
      </div>

      {dialog === 'suspend' && (
        <Modal title={`Suspend ${u.name}`} onClose={() => setDialog(null)} footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>Cancel</button><button className="btn btn-danger" onClick={() => setStatus('suspended')}>Suspend and notify</button></>}>
          <p className="muted" style={{ margin: 0 }}>The learner is signed out, their environment is stopped, and their data is kept. You can reactivate them at any time.</p>
          <div className="field"><label htmlFor="sus-reason">Reason (optional, included in the email)</label><textarea id="sus-reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title={`Delete ${u.name}`} onClose={() => setDialog(null)} footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>Cancel</button><button className="btn btn-danger" disabled={confirm !== u.email} onClick={remove}>Delete permanently</button></>}>
          <div className="alert error">Deletes the account, all progress and results, and the VS Code environment with its files. This cannot be undone. Export the data first if needed.</div>
          <div className="field"><label htmlFor="del-confirm">Type <strong>{u.email}</strong> to confirm</label><input id="del-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        </Modal>
      )}
    </div>
  );
}
