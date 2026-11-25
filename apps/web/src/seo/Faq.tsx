import { getLocale } from '../i18n';
import { t } from '../i18n';
import SEO from './pages.json';

/** Frequently asked questions, shown on the page (the same Q&A is described for search engines with schema.org FAQPage). */
export function Faq() {
  const items = SEO.faq[getLocale() === 'fr' ? 'fr' : 'en'];
  return (
    <section className="public-section" aria-labelledby="faq-title">
      <h2 id="faq-title" className="title-lg" style={{ marginBottom: 16 }}>{t('Frequently asked questions')}</h2>
      <div className="faq">
        {items.map((f) => (
          <details key={f.q} className="faq-item">
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
