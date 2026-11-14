import type { ReactNode } from 'react';
import { LangSwitch } from '../../i18n/LangSwitch';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { BrandMark } from '../../components/ui';
import { ThemeToggle } from '../../components/Shell';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div>
      <header className="public-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}><BrandMark /><span>LearnDBT Labs</span></Link>
        <nav aria-label="Public">
          <Link to="/paths">Learning paths</Link>
          <Link to="/certification">Certification</Link>
        </nav>
        <div className="grow" />
        <LangSwitch />
        <ThemeToggle />
        {user ? <Link className="btn btn-primary btn-sm" to="/app">Open my dashboard</Link> : (
          <>
            <Link className="btn btn-ghost btn-sm" to="/login">Sign in</Link>
            <Link className="btn btn-primary btn-sm" to="/register">Start learning</Link>
          </>
        )}
      </header>
      <main>{children}</main>
      <footer className="footer">LearnDBT Labs — a hands-on training platform for dbt and Analytics Engineering. dbt is a trademark of dbt Labs, Inc.; this platform is independent.</footer>
    </div>
  );
}
