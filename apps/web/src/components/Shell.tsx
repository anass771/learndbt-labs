import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { LangSwitch } from '../i18n/LangSwitch';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { useTheme } from '../lib/hooks';
import { BrandMark, Icon, Progress } from './ui';
import { SearchPalette } from './SearchPalette';

interface Crumb { label: string; to?: string }
const CrumbCtx = createContext<(c: Crumb[]) => void>(() => {});
export const useCrumbs = (crumbs: Crumb[]) => {
  const set = useContext(CrumbCtx);
  const key = JSON.stringify(crumbs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { set(crumbs); }, [key]);
};

/** Small shared summary refreshed on navigation: plan progress + open errors. */
function useSummary() {
  const loc = useLocation();
  const [s, setS] = useState<{ pct: number; plan: string; errors: number } | null>(null);
  useEffect(() => {
    Promise.all([api('/me/plan').catch(() => null), api('/me/errors').catch(() => null)]).then(([plan, errors]) => {
      setS({ pct: plan?.pct ?? 0, plan: plan?.session?.plan_name ?? '', errors: errors?.entries?.filter((e: any) => !e.resolved_at).length ?? 0 });
    });
  }, [loc.pathname]);
  return s;
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button className="icon-btn" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title="Toggle theme">
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  // The sidebar can be folded into an icon rail to give the content more room (remembered per browser).
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('ldl-sidebar') === 'collapsed'; } catch { return false; } });
  const toggleSidebar = () => setCollapsed((c) => { try { localStorage.setItem('ldl-sidebar', c ? 'open' : 'collapsed'); } catch { /* private mode */ } return !c; });
  const summary = useSummary();
  const link = (to: string, icon: string, label: string, extra?: ReactNode) => (
    <NavLink to={to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end={to === '/app'} title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined}>
      <Icon name={icon} /><span className="nav-text">{label}</span>{extra}
    </NavLink>
  );
  return (
    <CrumbCtx.Provider value={setCrumbs}>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
        <aside className="sidebar" aria-label="Main navigation">
          <Link to="/app" className="brand" aria-label="LearnDBT Labs"><BrandMark /><span className="nav-text">LearnDBT Labs<small>Analytics Engineering</small></span></Link>
          <div className="nav-label">Learn</div>
          {link('/app', 'dashboard', 'Today')}
          {link('/app/plan', 'path', 'My learning plan')}
          {link('/app/labs', 'lab', 'Labs')}
          {link('/app/workspace', 'code', 'Workspace')}
          <div className="nav-label">Certification</div>
          {link('/app/certification', 'cert', 'Certification Center')}
          {link('/app/mock-exams', 'exam', 'Mock exams')}
          {link('/app/errors', 'notebook', 'Error Notebook', summary?.errors ? <span className="count">{summary.errors}</span> : null)}
          {link('/app/practice', 'layers', 'Traps & flashcards')}
          {link('/app/reference', 'library', 'Glossary & cheat sheets')}
          {link('/app/notes', 'pencil', 'My notes')}
          <div className="nav-label">Account</div>
          {link('/app/profile', 'user', 'Profile')}
          {link('/app/badges', 'spark', 'Badges')}
          {link('/app/settings', 'settings', 'Settings')}
          {(user?.role === 'admin' || user?.role === 'trainer') && link('/admin', 'admin', user.role === 'admin' ? 'Administration' : 'Trainer space')}
          <div className="sidebar-progress">
            <div className="row between" style={{ marginBottom: 8 }}>
              <span className="eyebrow">{summary?.plan || 'Your path'}</span>
              <span className="num" style={{ fontWeight: 700, fontSize: 13 }}>{summary?.pct ?? 0}%</span>
            </div>
            <Progress value={summary?.pct ?? 0} size="thin" label="Learning path progress" />
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <button className="icon-btn" onClick={toggleSidebar} aria-label={collapsed ? 'Show the menu' : 'Hide the menu'} aria-pressed={collapsed} title={collapsed ? 'Show the menu' : 'Hide the menu'}><Icon name="sidebar" /></button>
            <nav className="crumbs grow" aria-label="Breadcrumb">
              {crumbs.map((c, i) => (
                <span key={i} className="row" style={{ gap: 8 }}>
                  {i > 0 && <span className="sep">/</span>}
                  {c.to && i < crumbs.length - 1 ? <Link to={c.to}>{c.label}</Link> : <span className={i === crumbs.length - 1 ? 'here' : ''}>{c.label}</span>}
                </span>
              ))}
            </nav>
            <SearchPalette />
            <LangSwitch />
        <ThemeToggle />
            <span className="avatar" title={user?.email}>{user?.name?.[0]?.toUpperCase()}</span>
            <button className="icon-btn" onClick={async () => { await logout(); nav('/'); }} aria-label="Sign out" title="Sign out"><Icon name="logout" /></button>
          </header>
          <main id="main" tabIndex={-1}><Outlet /></main>
        </div>
      </div>
    </CrumbCtx.Provider>
  );
}
