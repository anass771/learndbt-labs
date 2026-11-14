import { useEffect, useState, type ReactNode } from 'react';
import { LangSwitch } from '../../i18n/LangSwitch';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { api, fmtDate } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { ThemeToggle } from '../../components/Shell';
import { BrandMark, Eyebrow, Icon, Loading, Metric, PageHead, Progress } from '../../components/ui';

type NavItem = [to: string, icon: string, label: string, roles: ('admin' | 'trainer')[]];
const PEOPLE: NavItem[] = [
  ['', 'dashboard', 'Dashboard', ['admin', 'trainer']],
  ['requests', 'inbox', 'Access requests', ['admin']],
  ['learners', 'users', 'Learners', ['admin', 'trainer']],
  ['cohorts', 'group', 'Cohorts', ['admin', 'trainer']],
  ['discussions', 'chat', 'Discussions', ['admin', 'trainer']],
  ['feedback', 'star', 'Feedback', ['admin', 'trainer']],
  ['workspaces', 'code', 'Environments', ['admin', 'trainer']],
  ['audit', 'history', 'Audit log', ['admin']],
  ['emails', 'mail', 'Emails', ['admin']],
];
const CONTENT: NavItem[] = [
  ['plans', 'path', 'Training plans', ['admin']], ['modules', 'book', 'Modules', ['admin']], ['lessons', 'file', 'Lessons', ['admin']],
  ['labs', 'lab', 'Labs', ['admin']], ['quizzes', 'checklist', 'Quizzes', ['admin']], ['questions', 'question', 'Questions', ['admin']],
  ['mock_exams', 'exam', 'Mock exams', ['admin']], ['domains', 'cert', 'Exam domains', ['admin']], ['objectives', 'target', 'Certification objectives', ['admin']],
  ['skills', 'gauge', 'Skills', ['admin']], ['celebrations', 'party', 'Congratulations preview', ['admin']],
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
      <a href="#main" className="skip-link">Skip to content</a>
      <aside className="sidebar" aria-label="Administration">
        <Link to="/admin" className="brand"><BrandMark /><span>LearnDBT Labs<small>{role === 'admin' ? 'Admin portal' : 'Trainer portal'}</small></span></Link>
        <div className="nav-label">People</div>
        {PEOPLE.filter((n) => n[3].includes(role)).map((n) => item(n, n[0] === 'requests' && pending > 0 ? <span className="count">{pending}</span> : n[0] === 'discussions' && reported > 0 ? <span className="count" title="Reported messages">{reported}</span> : null))}
        {role === 'admin' && <><div className="nav-label">Content</div>{CONTENT.map((n) => item(n))}</>}
        <div className="sidebar-progress"><Link to="/app" className="nav-link"><Icon name="back" /> Learner view</Link></div>
      </aside>
      <div className="main">
        <header className="topbar">
          <span className="crumbs grow"><span className="here">{role === 'admin' ? 'Admin portal' : 'Trainer portal'}</span></span>
          <LangSwitch />
        <ThemeToggle />
          <span className="avatar" title={user?.email}>{user?.name?.[0]?.toUpperCase()}</span>
          <button className="icon-btn" aria-label="Sign out" onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" /></button>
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
      <PageHead eyebrow={isAdmin ? 'Admin portal' : 'Trainer portal'} title="Platform overview." lede="Access requests, learner progress, and the health of the learning environments." />
      {isAdmin && !d.emails.smtp_configured && <div className="alert warning" style={{ marginBottom: 20 }}>Emails are not configured yet: approvals work, but learners are not notified. <Link to="/admin/emails">Configure SMTP →</Link></div>}
      {isAdmin && d.emails.failed > 0 && <div className="alert error" style={{ marginBottom: 20 }}>{d.emails.failed} email(s) could not be delivered. <Link to="/admin/emails">See emails →</Link></div>}
      {d.discussions?.reported > 0 && <div className="alert warning" style={{ marginBottom: 20 }}>{d.discussions.reported} discussion message(s) reported by learners. <Link to="/admin/discussions">Review →</Link></div>}
      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <Link to={isAdmin ? '/admin/requests' : '/admin/learners'} className="card" style={{ textDecoration: 'none', color: 'inherit', borderColor: d.pending ? 'var(--brand-accent)' : undefined }}>
          <Metric value={d.pending} label="Pending access requests" /></Link>
        <div className="card"><Metric value={d.active_learners} label={`Active learners · ${d.active_7d} active this week`} /></div>
        <div className="card"><Metric value={d.avg_progress ?? '—'} unit={d.avg_progress != null ? '%' : undefined} label="Average progress" /></div>
        <div className="card"><Metric value={d.avg_readiness ?? '—'} unit={d.avg_readiness != null ? '%' : undefined} label="Average certification readiness" /></div>
      </div>
      {d.feedback?.count > 0 && <Link to="/admin/feedback" className="card row" style={{ marginBottom: 24, textDecoration: 'none', color: 'inherit', gap: 16 }}><strong style={{ fontSize: 22 }} className="row"><span style={{ color: '#ff9f0a', display: 'inline-flex' }}><Icon name="star" size={22} fill /></span> {d.feedback.average}/5</strong><span className="muted">Training rating · {d.feedback.count} feedback{d.feedback.count > 1 ? 's' : ''} from learners</span><span className="grow" /><span className="hint">Read the comments →</span></Link>}
      <div className="grid g-main">
        <div className="stack-lg">
          <section className="card">
            <div className="card-head"><Eyebrow tone="accent">Learners needing attention</Eyebrow><span className="hint">Inactive for 7+ days or average score below 50%</span></div>
            {d.at_risk.length ? (
              <table className="table"><thead><tr><th>Learner</th><th>Progress</th><th>Avg. score</th><th>Last activity</th></tr></thead>
                <tbody>{d.at_risk.map((l: any) => (
                  <tr key={l.id} className="clickable" onClick={() => (window.location.href = `/admin/learners/${l.id}`)}>
                    <td><strong>{l.name}</strong><div className="muted" style={{ fontSize: 12 }}>{l.cohort ?? l.email}</div></td>
                    <td style={{ width: 160 }}><div className="row" style={{ gap: 8 }}><div className="grow"><Progress value={l.pct} size="thin" /></div><span className="num" style={{ fontSize: 12 }}>{l.pct}%</span></div></td>
                    <td className="num">{l.avg_score != null ? `${l.avg_score}%` : '—'}</td><td className="muted">{ago(l.last_activity_at)}</td>
                  </tr>))}</tbody></table>
            ) : <p className="muted" style={{ margin: 0 }}>Nobody is falling behind.</p>}
          </section>
          <section className="card">
            <div className="card-head"><Eyebrow>Most advanced learners</Eyebrow><Link to="/admin/learners" className="btn btn-ghost btn-sm">All learners</Link></div>
            {d.top.length ? d.top.map((l: any) => (
              <Link key={l.id} to={`/admin/learners/${l.id}`} className="row" style={{ padding: '8px 0', color: 'inherit', textDecoration: 'none' }}>
                <span className="avatar">{l.name[0]}</span><div className="grow"><strong style={{ fontSize: 14 }}>{l.name}</strong><Progress value={l.pct} size="thin" /></div><span className="num" style={{ fontWeight: 700 }}>{l.pct}%</span>
              </Link>)) : <p className="muted" style={{ margin: 0 }}>No active learner yet.</p>}
          </section>
        </div>
        <aside className="stack-lg">
          {isAdmin && (
            <section className="card">
              <div className="card-head"><Eyebrow>Latest requests</Eyebrow><Link to="/admin/requests" className="btn btn-ghost btn-sm">Review</Link></div>
              {d.recent_requests.length ? <ul className="list-plain">{d.recent_requests.map((r: any) => <li key={r.id}><strong>{r.name}</strong> <span className="muted">· {r.company ?? r.email}</span><div className="subtle" style={{ fontSize: 12 }}>{fmtDate(r.created_at, true)}</div></li>)}</ul>
                : <p className="muted" style={{ margin: 0 }}>No pending request.</p>}
            </section>
          )}
          <section className="card">
            <div className="card-head"><Eyebrow>Learning environments</Eyebrow><Link to="/admin/workspaces" className="btn btn-ghost btn-sm">Details</Link></div>
            {d.vm ? <dl className="kv"><dt>Running now</dt><dd>{d.vm.running} / {d.vm.total}</dd><dt>RAM used</dt><dd>{Math.round(d.vm.memory_bytes / 1048576)} MB</dd><dt>Median start</dt><dd>{d.vm.start_p50 != null ? `${d.vm.start_p50.toFixed(1)} s` : '—'}</dd></dl>
              : <p className="muted" style={{ margin: 0 }}>Workspace service unreachable.</p>}
          </section>
          <section className="card"><div className="card-head"><Eyebrow>This week</Eyebrow></div><dl className="kv"><dt>New sign-ups</dt><dd>{d.signups_7d}</dd><dt>Suspended accounts</dt><dd>{d.suspended}</dd></dl></section>
        </aside>
      </div>
    </div>
  );
}

export function LegacyUsersRedirect() { return <Navigate to="/admin/learners" replace />; }
