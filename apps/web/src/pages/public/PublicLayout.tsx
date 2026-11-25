import type { ReactNode } from 'react';
import { LangSwitch } from '../../i18n/LangSwitch';
import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { BrandMark } from '../../components/ui';
import { ThemeToggle } from '../../components/Shell';

import { t } from '../../i18n';
import '../../styles/backdrop.css';
export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="pg">
      <span className="pg-blob a" /><span className="pg-blob b" /><span className="pg-blob c" />
      <header className="public-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}><BrandMark /><span>{t('LearnDBT Labs')}</span></Link>
        <nav aria-label={t('Public')}>
          <Link to="/paths">{t('Learning paths')}</Link>
          <Link to="/certification">{t('Certification')}</Link>
          <Link to="/guides">{t('Guides')}</Link>
        </nav>
        <div className="grow" />
        <LangSwitch />
        <ThemeToggle />
        {user ? <Link className="btn btn-primary btn-sm" to="/app">{t('Open my dashboard')}</Link> : (
          <>
            <Link className="btn btn-ghost btn-sm" to="/login">{t('Sign in')}</Link>
            <Link className="btn btn-primary btn-sm" to="/register">{t('Start learning')}</Link>
          </>
        )}
      </header>
      <main>{children}</main>
      <footer className="footer">{t('LearnDBT Labs — a hands-on training platform for dbt and Analytics Engineering. dbt is a trademark of dbt Labs, Inc.; this platform is independent.')}</footer>
    </div>
  );
}
