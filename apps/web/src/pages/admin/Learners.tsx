import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { del, fmtDate, fmtMinutes, patch, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Modal } from '../../components/Modal';
import { Empty, ErrorBox, Eyebrow, Icon, Loading, Metric, PageHead, pad2, Progress, SkillBars, StatusBadge, StatusIcon, Stars } from '../../components/ui';
import { BadgeMedal } from '../../components/Badge';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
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
      <PageHead eyebrow={t('Learners')} title={t('Follow every learner.')} lede={t('Progress, scores and activity of each account. Click a row for the full learner sheet.')} />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <input className="input" style={{ maxWidth: 280 }} placeholder={t('Search name, email, company…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Search')} />
        <select className="select" style={{ maxWidth: 170 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('Status')}><option value="active">{t('Active')}</option><option value="suspended">{t('Suspended')}</option><option value="rejected">{t('Rejected')}</option><option value="all">{t('All statuses')}</option></select>
        <select className="select" style={{ maxWidth: 220 }} value={cohort} onChange={(e) => setCohort(e.target.value)} aria-label={t('Cohort')}><option value="">{t('All cohorts')}</option><option value="none">{t('No cohort')}</option>{(cohorts.data?.cohorts ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className="select" style={{ maxWidth: 160 }} value={role} onChange={(e) => setRole(e.target.value)} aria-label={t('Role')}><option value="">{t('All roles')}</option><option value="learner">{t('Learners')}</option><option value="trainer">{t('Trainers')}</option><option value="admin">{t('Admins')}</option></select>
        <span className="muted" style={{ fontSize: 13 }}>{data ? t('{0} account(s)', data.learners.length) : ''}</span>
      </div>
      <div className="card flush">
        {!data ? <Loading /> : data.learners.length ? (
          <table className="table">
            <thead><tr><th>{t('Learner')}</th><th>{t('Cohort · plan')}</th><th style={{ width: 170 }}>{t('Progress')}</th><th>{t('Readiness')}</th><th>{t('Avg. score')}</th><th>{t('Labs')}</th><th>{t('Last activity')}</th><th>{t('Status')}</th></tr></thead>
            <tbody>{data.learners.map((l: any) => (
              <tr key={l.id} className="clickable" onClick={() => nav(`/admin/learners/${l.id}`)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/admin/learners/${l.id}`); }}>
                <td><strong>{l.name}</strong>{l.role !== 'learner' && <span className="badge primary" style={{ marginLeft: 6 }}>{l.role}</span>}<div className="muted" style={{ fontSize: 12 }}>{l.email}{l.company ? ` · ${l.company}` : ''}</div></td>
                <td>{l.cohort ?? <span className="subtle">—</span>}<div className="muted" style={{ fontSize: 12 }}>{l.plan ?? t('no plan yet')}</div></td>
                <td><div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={l.pct} size="thin" tone={l.pct === 100 ? 'success' : undefined} /></div><span className="num" style={{ fontSize: 12, fontWeight: 650 }}>{l.pct}%</span></div><div className="subtle" style={{ fontSize: 11 }}>{tx('{0}/{1} modules', l.modules_completed, l.modules_total)}</div></td>
                <td className="num">{l.readiness != null ? `${l.readiness}%` : '—'}</td>
                <td className="num">{l.avg_score != null ? `${l.avg_score}%` : '—'}</td>
                <td className="num">{l.labs_completed}</td>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{ago(l.last_activity_at)}{l.at_risk && <span className="badge accent" style={{ marginLeft: 6 }}>{t('at risk')}</span>}</td>
                <td><AccountBadge status={l.status} /></td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title={t('No learner matches these filters')} icon="user" />}
      </div>
    </div>
  );
}

function TimeChart({ days }: { days: { day: string; minutes: number }[] }) {
  const map = new Map(days.map((d) => [d.day, d.minutes]));
  const series = Array.from({ length: 30 }, (_, i) => { const d = new Date(Date.now() - (29 - i) * 86400_000).toISOString().slice(0, 10); return { day: d, m: map.get(d) ?? 0 }; });
  const max = Math.max(30, ...series.map((s) => s.m));
  return (
    <div role="img" aria-label={t('Learning minutes per day over the last 30 days')} style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 90 }}>
      {series.map((s) => <div key={s.day} title={t('{0}: {1} min', s.day, s.m)} style={{ flex: 1, height: `${Math.max(2, (s.m / max) * 100)}%`, background: s.m ? 'var(--brand-primary)' : 'var(--bg-subtle)', borderRadius: 2 }} />)}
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
    try { await post(`/admin/learners/${id}/status`, { status, reason: reason || undefined }); toast(status === 'active' ? t('Account reactivated — email sent') : t('Account suspended — email sent')); setDialog(null); setReason(''); reload(); } catch (e: any) { toast(e.message); }
  };
  const openEnv = async () => {
    const tab = window.open('about:blank', '_blank');
    try { const r = await post(`/admin/users/${id}/workspace`); if (tab) { tab.opener = null; tab.location.href = r.url; } toast(t('Opening the environment (recorded in their activity)')); } catch (e: any) { tab?.close(); toast(e.message); }
  };
  const remove = async () => { try { await del(`/admin/learners/${id}`); toast(t('Account and data deleted')); nav('/admin/learners'); } catch (e: any) { toast(e.message); } };
  return (
    <div className="page">
      <Link to="/admin/learners" className="eyebrow" style={{ textDecoration: 'none' }}><Icon name="back" size={13} /> {t('Learners')}</Link>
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
          {u.status === 'active' && <button className="btn btn-secondary" onClick={openEnv}><Icon name="code" size={15} /> {t('Open VS Code')}</button>}
          {isAdmin && u.status === 'active' && u.id !== me?.id && <button className="btn btn-ghost" onClick={() => setDialog('suspend')}>{t('Suspend')}</button>}
          {isAdmin && u.status === 'suspended' && <button className="btn btn-primary" onClick={() => setStatus(t('active'))}>{t('Reactivate')}</button>}
        </div>
      </div>

      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <div className="card"><Metric value={u.pct} unit="%" label={t('Progress · {0}/{1} modules', u.modules_completed, u.modules_total)} size="md" /></div>
        <div className="card"><Metric value={u.readiness ?? '—'} unit={u.readiness != null ? '%' : undefined} label={d.certification?.status ?? t('Certification readiness')} size="md" /></div>
        <div className="card"><Metric value={u.avg_score ?? '—'} unit={u.avg_score != null ? '%' : undefined} label={t('Average quiz score · {0} attempts', d.quizzes.length)} size="md" /></div>
        <div className="card"><Metric value={fmtMinutes(d.stats.learning_minutes)} label={t('Learning time · last seen {0}', ago(u.last_activity_at))} size="md" /></div>
      </div>

      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card flush">
            <div style={{ padding: '20px 24px 8px' }} className="row between"><Eyebrow>{t('Modules')}</Eyebrow><span className="hint">{d.session ? t('{0} · started {1}', d.session.plan_name, fmtDate(d.session.started_at)) : t('No plan chosen yet')}</span></div>
            {d.modules.map((m: any) => (
              <div key={m.id} className="row" style={{ padding: '10px 24px', borderTop: '1px solid var(--border)', gap: 12 }}>
                <span className="mono subtle" style={{ fontSize: 12, width: 22 }}>{pad2(m.ord)}</span><StatusIcon status={m.status} small />
                <span className="grow" style={{ fontSize: 14 }}>{m.title}</span>
                <span className="muted" style={{ fontSize: 12, width: 160 }}>{tx('{0}/{1} lessons · {2}/{3} labs{4}', m.lessons.completed, m.lessons.total, m.labs.completed, m.labs.total, m.quiz?.best != null ? t(' · quiz {0}%', m.quiz.best) : '')}</span>
                <div style={{ width: 90 }}><Progress value={m.pct} size="thin" tone={m.pct === 100 ? 'success' : undefined} /></div>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Labs')}</Eyebrow></div>
            {d.labs.length ? <table className="table"><thead><tr><th>{t('Lab')}</th><th>{t('Steps')}</th><th>{t('Attempts')}</th><th>{t('Status')}</th><th>{t('Completed')}</th></tr></thead>
              <tbody>{d.labs.map((l: any) => <tr key={l.lab_id}><td>{l.title}</td><td className="num">{l.steps_passed}/{l.steps_total}</td><td className="num">{l.attempts}</td><td><StatusBadge status={l.status} /></td><td className="muted">{fmtDate(l.completed_at)}</td></tr>)}</tbody></table>
              : <p className="muted" style={{ margin: 0 }}>{t('No lab started yet.')}</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Quizzes & mock exams')}</Eyebrow></div>
            {d.quizzes.length || d.mocks.length ? <table className="table"><thead><tr><th>{t('Assessment')}</th><th>{t('Score')}</th><th>{t('Answers')}</th><th>{t('Date')}</th></tr></thead>
              <tbody>
                {d.mocks.map((m: any) => <tr key={`m${m.id}`}><td><strong>{m.title}</strong> <span className="badge outline">{m.mode}</span></td><td><span className={`badge ${m.passed ? 'success' : 'warning'}`}>{m.score_pct}%</span></td><td>—</td><td className="muted">{fmtDate(m.submitted_at, true)}</td></tr>)}
                {d.quizzes.map((q: any) => <tr key={q.id}><td>{q.title}</td><td><span className={`badge ${q.passed ? 'success' : 'warning'}`}>{q.score_pct}%</span></td><td className="num">{q.correct}/{q.total}</td><td className="muted">{fmtDate(q.submitted_at, true)}</td></tr>)}
              </tbody></table> : <p className="muted" style={{ margin: 0 }}>{t('No assessment taken yet.')}</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Learning time — last 30 days')}</Eyebrow></div>
            <TimeChart days={d.time_by_day} />
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Recent activity')}</Eyebrow></div>
            {d.activity.length ? <ul className="list-plain">{d.activity.map((a: any, i: number) => <li key={i} className="row between"><span>{a.label ?? a.kind}</span><span className="subtle" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDate(a.created_at, true)}</span></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>{t('No activity yet.')}</p>}
          </section>
        </div>

        <aside className="stack-lg">
          {isAdmin && (
            <section className="card stack">
              <Eyebrow>{t('Settings')}</Eyebrow>
              <div className="field"><label htmlFor="ld-plan">{t('Training plan')}</label>
                <select id="ld-plan" className="select" value={d.session?.plan_id ?? ''} onChange={(e) => e.target.value && change({ plan_id: e.target.value }, t('Plan changed (progress kept)'))}>
                  {!d.session && <option value="">{t('— none —')}</option>}
                  {(catalog.data?.plans ?? []).filter((p: any) => !p.is_custom).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  {d.session && !(catalog.data?.plans ?? []).some((p: any) => p.id === d.session.plan_id && !p.is_custom) && <option value={d.session.plan_id}>{d.session.plan_name}</option>}
                </select></div>
              {d.session && <label className="row" style={{ fontSize: 14 }}><input type="checkbox" checked={!!d.session.with_sql} onChange={(e) => change({ plan_id: d.session.plan_id, sql: e.target.checked }, t('Path updated (progress kept)'))} /> {t('Include the SQL Bootcamp')}</label>}
              <div className="field"><label htmlFor="ld-cohort">{t('Cohort')}</label>
                <select id="ld-cohort" className="select" value={u.cohort_id ?? ''} onChange={(e) => change({ cohort_id: e.target.value ? Number(e.target.value) : null }, t('Cohort updated'))}>
                  <option value="">{t('No cohort')}</option>{(cohorts.data?.cohorts ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></div>
              <div className="field"><label htmlFor="ld-role">{t('Role')}</label>
                <select id="ld-role" className="select" value={u.role} disabled={u.id === me?.id} onChange={(e) => change({ role: e.target.value }, t('Role updated'))}>
                  <option value="learner">{t('Learner')}</option><option value="trainer">{t('Trainer')}</option><option value="admin">{t('Admin')}</option>
                </select></div>
            </section>
          )}
          {d.certification && (
            <section className="card">
              <div className="card-head"><Eyebrow>{t('Exam domains')}</Eyebrow></div>
              {d.certification.domains.map((dm: any) => <div key={dm.id} style={{ marginBottom: 8 }}><div className="row between" style={{ fontSize: 12.5 }}><span>{dm.code} · {dm.name}</span><strong className="num">{dm.pct}%</strong></div><Progress value={dm.pct} size="thin" /></div>)}
            </section>
          )}
          <section className="card"><div className="card-head"><Eyebrow>{t('Skills')}</Eyebrow></div><SkillBars skills={d.skills} limit={8} /></section>
          <section className="card">
            <div className="card-head"><Eyebrow tone="accent">{t('Weak points')}</Eyebrow><span className="hint">{tx('{0} open · {1} resolved', d.errors.open, d.errors.resolved)}</span></div>
            {d.errors.by_skill.length ? <ul className="list-plain">{d.errors.by_skill.map((e: any) => <li key={e.name} className="row between"><span>{e.name}</span><span>{e.open > 0 && <span className="badge accent">{tx('{0} open', e.open)}</span>} <span className="subtle num" style={{ fontSize: 12 }}>{e.n}×</span></span></li>)}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('No mistakes recorded.')}</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Badges')}</Eyebrow><span className="hint">{tx('{0} earned', d.badges.length)}</span></div>
            {d.badges.length ? <div className="badge-strip">{d.badges.map((b: any) => <span key={b.id} title={`${b.title.en} — ${b.description.en}`}><BadgeMedal badge={b} size={38} /></span>)}</div> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('No badge yet.')}</p>}
          </section>
          {d.feedback && (
            <section className="card">
              <div className="card-head"><Eyebrow>{t('Feedback on the training')}</Eyebrow><span className="hint">{fmtDate(d.feedback.updated_at)}</span></div>
              <Stars value={d.feedback.rating} size={18} />
              {d.feedback.comment && <p className="muted" style={{ margin: '8px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' }}>{d.feedback.comment}</p>}
            </section>
          )}
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Profile')}</Eyebrow></div>
            <dl className="kv"><dt>{t('Registered')}</dt><dd>{fmtDate(u.created_at)}</dd><dt>{t('Consent')}</dt><dd>{u.consent_at ? fmtDate(u.consent_at) : '—'}</dd><dt>{t('Target date')}</dt><dd>{d.session?.target_date ? fmtDate(d.session.target_date) : '—'}</dd><dt>{t('Level')}</dt><dd>{d.session?.starting_point?.level ?? '—'}</dd></dl>
            {u.motivation && <p className="muted" style={{ fontSize: 13, marginTop: 12 }}><em>“{u.motivation}”</em></p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('History')}</Eyebrow></div>
            {d.audit.length ? <ul className="list-plain">{d.audit.map((a: any, i: number) => <li key={i}><strong style={{ fontSize: 13 }}>{a.action.replace('account.', '').replace('_', ' ')}</strong><div className="subtle" style={{ fontSize: 12 }}>{a.actor_email ?? t('system')} · {fmtDate(a.created_at, true)}{a.details?.reason ? ` · ${a.details.reason}` : ''}</div></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>—</p>}
          </section>
          {isAdmin && u.id !== me?.id && (
            <section className="card stack">
              <Eyebrow>{t('Data (GDPR)')}</Eyebrow>
              <a className="btn btn-secondary" href={`/api/admin/learners/${id}/export`} download>{t('Export the learner\'s data')}</a>
              <button className="btn btn-danger" onClick={() => setDialog('delete')}>{t('Delete account and data')}</button>
            </section>
          )}
        </aside>
      </div>

      {dialog === 'suspend' && (
        <Modal title={t('Suspend {0}', u.name)} onClose={() => setDialog(null)} footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>{t('Cancel')}</button><button className="btn btn-danger" onClick={() => setStatus(t('suspended'))}>{t('Suspend and notify')}</button></>}>
          <p className="muted" style={{ margin: 0 }}>{t('The learner is signed out, their environment is stopped, and their data is kept. You can reactivate them at any time.')}</p>
          <div className="field"><label htmlFor="sus-reason">{t('Reason (optional, included in the email)')}</label><textarea id="sus-reason" className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title={t('Delete {0}', u.name)} onClose={() => setDialog(null)} footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>{t('Cancel')}</button><button className="btn btn-danger" disabled={confirm !== u.email} onClick={remove}>{t('Delete permanently')}</button></>}>
          <div className="alert error">{t('Deletes the account, all progress and results, and the VS Code environment with its files. This cannot be undone. Export the data first if needed.')}</div>
          <div className="field"><label htmlFor="del-confirm">{tx('Type {0} to confirm', <strong>{u.email}</strong>)}</label><input id="del-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        </Modal>
      )}
    </div>
  );
}
