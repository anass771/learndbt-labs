import { Link } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import PromoVideo from '../../components/PromoVideo';
import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
import { LandingHeader, LandingFooter, Shot } from './LandingChrome';
import { DEMO } from './demoData';

/**
 * Guided tour of the platform: every feature, shown with a real screenshot in the current theme.
 * Same look as the home page (styles/landing.css, scoped under .lp).
 */
export default function Demo() {
  const { user } = useAuth();
  const total = DEMO.reduce((n, g) => n + g.items.length, 0);
  let n = 0;
  return (
    <div className="lp">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <LandingHeader />
      <div className="l-wrap tour-top">
        <span className="kick">{t('Guided tour')}</span>
        <h1>{tx('The whole platform, {0}', <em>{t('screen by screen.')}</em>)}</h1>
        <p>{t('This is what you find when you sign in: {0} features, shown with real screenshots. The SQL Bootcamp is optional.', total)}</p>
      </div>
      <div className="l-wrap" style={{ marginBottom: 32 }}><PromoVideo /></div>
      <nav className="toc" aria-label={t('Guided tour')}><div className="l-wrap">
        {DEMO.map((g, i) => <a key={g.title} href={`#g${i}`}>{t(g.title)}</a>)}
      </div></nav>
      <div className="l-wrap">
        {DEMO.map((g, gi) => (
          <section className="grp" id={`g${gi}`} key={g.title}>
            <span className="kick">{String(gi + 1).padStart(2, '0')}</span>
            <h2>{t(g.title)}</h2>
            <p className="gs">{t(g.sub)}</p>
            <div className="tgrid">
              {g.items.map((it) => {
                n += 1;
                const wide = it.key === 'workspace' || (it === g.items[g.items.length - 1] && g.items.length % 2 === 1 && !g.items.some((x) => x.key === 'workspace'));
                return (
                  <div className={`tf${wide ? ' wide' : ''}`} key={it.key}>
                    <div className="sc"><div className="fb"><i /><i /><i /></div><Shot name={it.key} alt={t(it.title)} /></div>
                    <div className="tx">
                      <span className="n">{String(n).padStart(2, '0')} · {t(it.label).toUpperCase()}{it.key === 'sqllab' && <span className="tag">{t('Optional')}</span>}</span>
                      <h3>{t(it.title)}</h3><p>{t(it.desc)}</p>
                      <ul>{it.bullets.map((b) => <li key={b}>{t(b)}</li>)}</ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <div className="tour-cta"><div className="final"><h2>{t('Ready to try it?')}</h2><p>{t('Request your access: we answer by email.')}</p>
          <Link className="l-btn l" to={user ? '/app' : '/register'}>{user ? t('Open my dashboard') : t('Request access')} →</Link></div></div>
      </div>
      <LandingFooter />
    </div>
  );
}
