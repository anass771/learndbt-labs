import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { BrandMark } from '../../components/ui';
import { ThemeToggle } from '../../components/Shell';
import { LangSwitch } from '../../i18n/LangSwitch';
import { t } from '../../i18n';
import '../../styles/landing.css';

/** Header, footer and a theme-aware screenshot, shared by the home page and the guided tour. */
export function LandingHeader() {
  const { user } = useAuth();
  return (
    <header>
      <div className="l-wrap l-bar">
        <Link className="logo" to="/"><BrandMark size={32} /> {t('LearnDBT Labs')}</Link>
        <nav aria-label={t('Public')}>
          <Link to="/paths">{t('Learning paths')}</Link>
          <Link to="/certification">{t('Certification')}</Link>
          <Link to="/demo">{t('Demo')}</Link>
          <Link to="/guides">{t('Guides')}</Link>
          <a href="/#programme">{t('Curriculum')}</a>
          <a href="/#faq">{t('FAQ')}</a>
        </nav>
        <span className="sp" />
        <LangSwitch />
        <ThemeToggle />
        {user ? <Link className="l-btn p" to="/app">{t('Open my dashboard')}</Link> : (
          <>
            <Link className="l-btn" to="/login">{t('Sign in')}</Link>
            <Link className="l-btn p" to="/register">{t('Request access')}</Link>
          </>
        )}
      </div>
    </header>
  );
}


export function LandingFooter() {
  return (
    <footer><div className="l-wrap"><div className="cols">
        <div><div className="logo" style={{ color: 'var(--ink)' }}><BrandMark size={32} /> {t('LearnDBT Labs')}</div><p style={{ margin: '14px 0 0', maxWidth: 300 }}>{t('Hands-on training for dbt and the Analytics Engineer job.')}</p></div>
        <div><h5>{t('Training')}</h5><Link to="/paths">{t('Learning paths')}</Link><Link to="/demo">{t('Guided tour')}</Link><a href="/#programme">{t('Curriculum')}</a></div>
        <div><h5>{t('Certification')}</h5><Link to="/certification">{t('Exam domains')}</Link><Link to="/certification">{t('Mock exams')}</Link><Link to="/guides/dbt-analytics-engineering-certification">{t('Exam guide')}</Link><Link to="/guides">{t('Guides')}</Link></div>
        <div><h5>{t('Account')}</h5><Link to="/login">{t('Sign in')}</Link><Link to="/register">{t('Request access')}</Link><Link to="/privacy">{t('Privacy')}</Link></div>
      </div><div className="legal"><span>© LearnDBT Labs</span><span>{t('Not affiliated with dbt Labs. “dbt” is a trademark of dbt Labs, Inc.')}</span></div></div></footer>
  );
}

/** A screenshot of the app in the current theme: light picture in light mode, dark picture in dark mode (pure CSS, follows the theme button and the system). */
export function Shot({ name, alt, lazy = true }: { name: string; alt: string; lazy?: boolean }) {
  const common = { width: 1000, height: 625, alt, loading: lazy ? ('lazy' as const) : ('eager' as const) };
  return (
    <>
      <img className="shot-l" src={`/demo/light/${name}.webp`} {...common} />
      <img className="shot-d" src={`/demo/dark/${name}.webp`} {...common} />
    </>
  );
}
