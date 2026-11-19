import { useEffect, useState, type ReactNode } from 'react';
import { LangSwitch } from '../../i18n/LangSwitch';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { api, fmtDate } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { ThemeToggle } from '../../components/Shell';
import { BrandMark, Eyebrow, Icon, Loading, Metric, PageHead, Progress } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
type NavItem = [to: string, icon: string, label: string, roles: ('admin' | 'trainer')[]];
const PEOPLE: NavItem[] = [
  ['', 'dashboard', t('Dashboard'), ['admin', 'trainer']],
  ['requests', 'inbox', t('Access requests'), ['admin']],
  ['learners', 'users', t('Learners'), ['admin', 'trainer']],
  ['visits', 'eye', t('Visits'), ['admin']],
  ['cohorts', 'group', t('Cohorts'), ['admin', 'trainer']],
  ['discussions', 'chat', t('Discussions'), ['admin', 'trainer']],
  ['feedback', 'star', t('Feedback'), ['admin', 'trainer']],
  ['workspaces', 'code', t('Environments'), ['admin', 'trainer']],
  ['audit', 'history', t('Audit log'), ['admin']],
  ['emails', 'mail', t('Emails'), ['admin']],
];
const CONTENT: NavItem[] = [
  ['plans', 'path', t('Training plans'), ['admin']], ['modules', 'book', t('Modules'), ['admin']], ['lessons', 'file', t('Lessons'), ['admin']],
  ['labs', 'lab', t('Labs'), ['admin']], ['quizzes', 'checklist', t('Quizzes'), ['admin']], ['questions', 'question', t('Questions'), ['admin']],
  ['mock_exams', 'exam', t('Mock exams'), ['admin']], ['domains', 'cert', t('Exam domains'), ['admin']], ['objectives', 'target', t('Certification objectives'), ['admin']],
  ['skills', 'gauge', t('Skills'), ['admin']], ['celebrations', 'party', t('Congratulations preview'), ['admin']],
];

/** Administrator portal: a separate space, with its own navigation, centred on people. */
export default function AdminLayout() {
  const { logout, user } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const role = user?.role === 'admin' ? 'admin' : 'trainer';
  const [pending, setPending] = useState(0);
  const [reported, setReported] = useState(0);
  useEffect(() => { api('/admin/overview').then((o) => { setPending(o.pending); setReported(o.discussions?.reported ?? 0); }).catch(() => {}); }, [loc.pathname]);
  const item = ([to, icon, label]: NavItem, extra?: ReactNode) => (
    <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end={!to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon name={icon} /><span className="nav-text">{label}</span>{extra}</NavLink>
  );
  return (
    <div className="shell">
      <a href="#main" className="skip-link">{t('Skip to content')}</a>
      <aside className="sidebar" aria-label={t('Administration')}>
        <Link to="/admin" className="brand"><BrandMark /><span>{tx('LearnDBT Labs{0}', <small>{role === 'admin' ? t('Admin portal') : t('Trainer portal')}</small>)}</span></Link>
        <div className="nav-label">{t('People')}</div>
        {PEOPLE.filter((n) => n[3].includes(role)).map((n) => item(n, n[0] === 'requests' && pending > 0 ? <span className="count">{pending}</span> : n[0] === 'discussions' && reported > 0 ? <span className="count" title={t('Reported messages')}>{reported}</span> : null))}
        {role === 'admin' && <><div className="nav-label">{t('Content')}</div>{CONTENT.map((n) => item(n))}</>}
        <div className="sidebar-progress"><Link to="/app" className="nav-link"><Icon name="back" /> {t('Learner view')}</Link></div>
      </aside>
      <div className="main">
        <header className="topbar">
          <span className="crumbs grow"><span className="here">{role === 'admin' ? t('Admin portal') : t('Trainer portal')}</span></span>
          <LangSwitch />
        <ThemeToggle />
          <span className="avatar" title={user?.email}>{user?.name?.[0]?.toUpperCase()}</span>
          <button className="icon-btn" aria-label={t('Sign out')} onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" /></button>
        </header>
        <main id="main" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}

const ago = (iso?: string | null) => {
  if (!iso) return 'never';
  const d = (Date.now() - Date.parse(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')) / 86400_000;
  return d < 1 ? 'today' : d < 2 ? 'yesterday' : `${Math.floor(d)} days ago`;
};

export function AdminDashboard() {
  const { user } = useAuth();
  const { data: d, error } = useApi<any>('/admin/overview');
  if (error) return <div className="page"><div className="alert error">{error.message}</div></div>;
  if (!d) return <Loading />;
  const isAdmin = user?.role === 'admin';
  return (
    <div className="page">
      <PageHead eyebrow={isAdmin ? t('Admin portal') : t('Trainer portal')} title={t('Platform overview.')} lede={t('Access requests, learner progress, and the health of the learning environments.')} />
      {isAdmin && !d.emails.smtp_configured && <div className="alert warning" style={{ marginBottom: 20 }}>{tx('Emails are not configured yet: approvals work, but learners are not notified. {0}', <Link to="/admin/emails">{t('Configure SMTP →')}</Link>)}</div>}
      {isAdmin && d.emails.failed > 0 && <div className="alert error" style={{ marginBottom: 20 }}>{tx('{0} email(s) could not be delivered. {1}', d.emails.failed, <Link to="/admin/emails">{t('See emails →')}</Link>)}</div>}
      {d.discussions?.reported > 0 && <div className="alert warning" style={{ marginBottom: 20 }}>{tx('{0} discussion message(s) reported by learners. {1}', d.discussions.reported, <Link to="/admin/discussions">{t('Review →')}</Link>)}</div>}
      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <Link to={isAdmin ? '/admin/requests' : '/admin/learners'} className="card" style={{ textDecoration: 'none', color: 'inherit', borderColor: d.pending ? 'var(--brand-accent)' : undefined }}>
          <Metric value={d.pending} label={t('Pending access requests')} /></Link>
        <div className="card"><Metric value={d.active_learners} label={t('Active learners · {0} active this week', d.active_7d)} /></div>
        <div className="card"><Metric value={d.avg_progress ?? '—'} unit={d.avg_progress != null ? '%' : undefined} label={t('Average progress')} /></div>
        <div className="card"><Metric value={d.avg_readiness ?? '—'} unit={d.avg_readiness != null ? '%' : undefined} label={t('Average certification readiness')} /></div>
      </div>
      {d.feedback?.count > 0 && <Link to="/admin/feedback" className="card row" style={{ marginBottom: 24, textDecoration: 'none', color: 'inherit', gap: 16 }}><strong style={{ fontSize: 22 }} className="row"><span style={{ color: '#ff9f0a', display: 'inline-flex' }}><Icon name="star" size={22} fill /></span> {d.feedback.average}/5</strong><span className="muted">{tx('Training rating · {0} feedback{1} from learners', d.feedback.count, d.feedback.count > 1 ? 's' : '')}</span><span className="grow" /><span className="hint">{t('Read the comments →')}</span></Link>}
      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow tone="accent">{t('Learners needing attention')}</Eyebrow><span className="hint">{t('Inactive for 7+ days or average score below 50%')}</span></div>
            {d.at_risk.length ? (
              <table className="table"><thead><tr><th>{t('Learner')}</th><th>{t('Progress')}</th><th>{t('Avg. score')}</th><th>{t('Last activity')}</th></tr></thead>
                <tbody>{d.at_risk.map((l: any) => (
                  <tr key={l.id} className="clickable" onClick={() => (window.location.href = `/admin/learners/${l.id}`)}>
                    <td><strong>{l.name}</strong><div className="muted" style={{ fontSize: 12 }}>{l.cohort ?? l.email}</div></td>
                    <td style={{ width: 160 }}><div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={l.pct} size="thin" /></div><span className="num" style={{ fontSize: 12 }}>{l.pct}%</span></div></td>
                    <td className="num">{l.avg_score != null ? `${l.avg_score}%` : '—'}</td><td className="muted">{ago(l.last_activity_at)}</td>
                  </tr>))}</tbody></table>
            ) : <p className="muted" style={{ margin: 0 }}>{t('Nobody is falling behind.')}</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Most advanced learners')}</Eyebrow><Link to="/admin/learners" className="btn btn-ghost btn-sm">{t('All learners')}</Link></div>
            {d.top.length ? d.top.map((l: any) => (
              <Link key={l.id} to={`/admin/learners/${l.id}`} className="row" style={{ padding: '8px 0', color: 'inherit', textDecoration: 'none' }}>
                <span className="avatar">{l.name[0]}</span><div className="grow"><strong style={{ fontSize: 14 }}>{l.name}</strong><Progress value={l.pct} size="thin" /></div><span className="num" style={{ fontWeight: 700 }}>{l.pct}%</span>
              </Link>)) : <p className="muted" style={{ margin: 0 }}>{t('No active learner yet.')}</p>}
          </section>
        </div>
        <aside className="stack-lg">
          {isAdmin && (
            <section className="card">
              <div className="card-head"><Eyebrow>{t('Latest requests')}</Eyebrow><Link to="/admin/requests" className="btn btn-ghost btn-sm">{t('Review')}</Link></div>
              {d.recent_requests.length ? <ul className="list-plain">{d.recent_requests.map((r: any) => <li key={r.id}><strong>{r.name}</strong> <span className="muted">· {r.company ?? r.email}</span><div className="subtle" style={{ fontSize: 12 }}>{fmtDate(r.created_at, true)}</div></li>)}</ul>
                : <p className="muted" style={{ margin: 0 }}>{t('No pending request.')}</p>}
            </section>
          )}
          <section className="card">
            <div className="card-head"><Eyebrow>{t('Learning environments')}</Eyebrow><Link to="/admin/workspaces" className="btn btn-ghost btn-sm">{t('Details')}</Link></div>
            {d.vm ? <dl className="kv"><dt>{t('Running now')}</dt><dd>{d.vm.running} / {d.vm.total}</dd><dt>{t('RAM used')}</dt><dd>{tx('{0} MB', Math.round(d.vm.memory_bytes / 1048576))}</dd><dt>{t('Median start')}</dt><dd>{d.vm.start_p50 != null ? `${d.vm.start_p50.toFixed(1)} s` : '—'}</dd></dl>
              : <p className="muted" style={{ margin: 0 }}>{t('Workspace service unreachable.')}</p>}
          </section>
          <section className="card"><div className="card-head"><Eyebrow>{t('This week')}</Eyebrow></div><dl className="kv"><dt>{t('New sign-ups')}</dt><dd>{d.signups_7d}</dd><dt>{t('Suspended accounts')}</dt><dd>{d.suspended}</dd></dl></section>
        </aside>
      </div>
    </div>
  );
}

export function LegacyUsersRedirect() { return <Navigate to="/admin/learners" replace />; }
