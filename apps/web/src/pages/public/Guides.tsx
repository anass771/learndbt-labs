import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Markdown } from '../../components/Markdown';
import { Icon, Loading } from '../../components/ui';
import { PublicLayout } from './PublicLayout';
import { getLocale, t } from '../../i18n';
import GUIDES from '../../seo/guides/index.json';

/**
 * Guides: articles that answer the questions people search for (the exam, how long to prepare, what dbt is…).
 * The texts are Markdown files in src/seo/guides/<slug>/<en|fr>.md, also written as static HTML at build time
 * for search engines (scripts/prerender.mjs).
 */
type Lang = 'en' | 'fr';
const lang = (): Lang => (getLocale() === 'fr' ? 'fr' : 'en');
const files = import.meta.glob('../../seo/guides/*/*.md', { query: '?raw', import: 'default' }) as Record<string, () => Promise<string>>;
const fmt = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(lang() === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function GuidesIndex() {
  const l = lang();
  return (
    <PublicLayout>
      <section className="public-section">
        <span className="eyebrow" style={{ color: 'var(--text)' }}>{t('Guides')}</span>
        <h1 className="title-xl" style={{ margin: '8px 0 12px' }}>{t('dbt and certification guides')}</h1>
        <p className="lede">{t('Practical answers to the questions people ask before learning dbt and taking the dbt Analytics Engineering certification.')}</p>
        <div className="guide-list">
          {GUIDES.map((g) => (
            <Link key={g.slug} to={`/guides/${g.slug}`} className="card guide-card">
              <h2 className="title-md">{g[l].title}</h2>
              <p className="muted">{g[l].description}</p>
              <span className="guide-more">{t('Read the guide')} <Icon name="arrow" size={15} /></span>
            </Link>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function GuidePage() {
  const { slug } = useParams();
  const l = lang();
  const g = GUIDES.find((x) => x.slug === slug);
  const [body, setBody] = useState<string | null>(null);
  useEffect(() => {
    setBody(null);
    const load = g && (files[`../../seo/guides/${g.slug}/${l}.md`] ?? files[`../../seo/guides/${g.slug}/en.md`]);
    load?.().then(setBody);
    window.scrollTo(0, 0);
  }, [g, l]);
  if (!g) return <Navigate to="/guides" replace />;
  const others = GUIDES.filter((x) => x.slug !== g.slug);
  return (
    <PublicLayout>
      <article className="public-section guide">
        <nav className="guide-crumbs" aria-label={t('Breadcrumb')}><Link to="/guides">{t('Guides')}</Link> / <span>{g[l].title}</span></nav>
        <h1 className="title-xl">{g[l].title}</h1>
        <p className="muted guide-date">{t('Updated on {0}', fmt(g.date))}</p>
        {body === null ? <Loading /> : <Markdown source={body} terms={false} />}
        <div className="card guide-cta">
          <div><strong>{t('Learn dbt by building, in your browser')}</strong><p className="muted" style={{ margin: '4px 0 0' }}>{t('VS Code labs checked automatically, a SQL Bootcamp and three timed mock exams.')}</p></div>
          <Link to="/register" className="btn btn-primary">{t('Request access')}</Link>
        </div>
      </article>
      <section className="public-section guide">
        <h2 className="title-lg" style={{ marginBottom: 12 }}>{t('Other guides')}</h2>
        <ul className="guide-others">{others.map((x) => <li key={x.slug}><Link to={`/guides/${x.slug}`}>{x[l].title}</Link></li>)}</ul>
      </section>
    </PublicLayout>
  );
}
