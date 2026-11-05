import { Link, Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { fmtDate } from '../../lib/api';
import { ThemeToggle } from '../../components/Shell';
import { BrandMark, Eyebrow, Icon, Loading, Metric, PageHead } from '../../components/ui';

const NAV: [string, string, string][] = [
  ['', 'dashboard', 'Overview'], ['plans', 'path', 'Training plans'], ['modules', 'book', 'Modules'], ['lessons', 'file', 'Lessons'],
  ['labs', 'lab', 'Labs'], ['quizzes', 'exam', 'Quizzes'], ['questions', 'notebook', 'Questions'], ['mock_exams', 'clock', 'Mock exams'],
  ['domains', 'cert', 'Exam domains'], ['objectives', 'target', 'Certification objectives'], ['skills', 'spark', 'Skills'], ['users', 'user', 'Users'],
  ['workspaces', 'code', 'Workspaces'],
];
const TRAINER_NAV = new Set(['users', 'workspaces']);

export default function AdminLayout() {
  const { logout, user } = useAuth();
  const nav = useNavigate();
  const items = NAV.filter(([to]) => user?.role === 'admin' || TRAINER_NAV.has(to));
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Administration">
        <Link to="/admin" className="brand"><BrandMark /><span>LearnDBT Labs<small>Administration</small></span></Link>
        <div className="nav-label">Content & users</div>
        {items.map(([to, icon, label]) => (
          <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end={!to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon name={icon} />{label}</NavLink>
        ))}
        <div className="sidebar-progress"><Link to="/app" className="nav-link"><Icon name="back" /> Back to learning</Link></div>
      </aside>
      <div className="main">
        <header className="topbar"><span className="crumbs grow"><span className="here">Administration</span></span><ThemeToggle /><button className="icon-btn" aria-label="Sign out" onClick={async () => { await logout(); nav('/'); }}><Icon name="logout" /></button></header>
        <Outlet />
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const { user } = useAuth();
  if (user?.role === 'trainer') return <Navigate to="/admin/workspaces" replace />;
  return <AdminStats />;
}

function AdminStats() {
  const { data: d } = useApi<any>('/admin/stats');
  if (!d) return <Loading />;
  return (
    <div className="page">
      <PageHead eyebrow="Administration" title="Platform overview." lede="Manage plans, curriculum, labs, assessments and certification objectives without touching the code. Every content change is versioned." />
      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <div className="card"><Metric value={d.users} label="Users" /></div>
        <div className="card"><Metric value={d.active_7d} label="Active in the last 7 days" /></div>
        <div className="card"><Metric value={d.labs_completed} label="Labs completed" /></div>
        <div className="card"><Metric value={d.avg_quiz ?? '—'} unit={d.avg_quiz != null ? '%' : undefined} label={`Average quiz score · ${d.quiz_attempts} attempts`} /></div>
      </div>
      <div className="grid g-3">
        <section className="card"><div className="card-head"><Eyebrow>Active sessions by plan</Eyebrow></div>
          <ul className="list-plain">{d.plans.map((p: any) => <li key={p.name} className="row between"><span>{p.name}</span><strong className="num">{p.n}</strong></li>)}</ul></section>
        <section className="card"><div className="card-head"><Eyebrow>Hardest questions</Eyebrow></div>
          {d.hardest_questions.length ? <ul className="list-plain">{d.hardest_questions.map((q: any) => <li key={q.id}><Link to={`/admin/questions/${q.id}`}>{q.prompt.slice(0, 90)}</Link><div className="subtle" style={{ fontSize: 12 }}>{q.pct}% correct · {q.answers} answers</div></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>No answers yet.</p>}</section>
        <section className="card"><div className="card-head"><Eyebrow>Recent content changes</Eyebrow></div>
          {d.recent_versions.length ? <ul className="list-plain">{d.recent_versions.map((v: any, i: number) => <li key={i}><Link to={`/admin/${v.entity}/${v.entity_id}`}>{v.entity} · {v.entity_id}</Link><div className="subtle" style={{ fontSize: 12 }}>v{v.version} · {v.author ?? '—'} · {fmtDate(v.created_at, true)}</div></li>)}</ul> : <p className="muted" style={{ margin: 0 }}>No change yet.</p>}</section>
      </div>
      <div className="grid g-4" style={{ marginTop: 24 }}>
        {Object.entries(d.content).map(([k, v]) => <div className="card tight" key={k}><Metric value={v as number} label={k} size="md" /></div>)}
      </div>
    </div>
  );
}
