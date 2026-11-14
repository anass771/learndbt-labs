import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { Markdown } from '../components/Markdown';
import { ErrorBox, Icon, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { getLocale, t, t as _t } from '../i18n';
interface Term { id: string; en: string; fr: string; chapter: number; module: string | null; def: { en: string; fr: string } | null; chip?: string }
interface Sheet { id: string; title: string; body: string }

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The book's appendices: the English–French glossary and the cheat sheets for the last weeks. */
export default function Reference() {
  const [params, setParams] = useSearchParams();
  const sheetId = params.get('sheet');
  const sheets = useApi<{ sheets: Sheet[] }>('/cheatsheets');
  const sheet = sheets.data?.sheets.find((s) => s.id === sheetId);
  useCrumbs(sheet ? [{ label: t('Glossary & cheat sheets'), to: '/app/reference' }, { label: sheet.title }] : [{ label: t('Glossary & cheat sheets') }]);

  if (sheet) {
    const all = sheets.data!.sheets;
    const k = all.indexOf(sheet);
    return (
      <div className="page cheat">
        <div className="row between wrap no-print" style={{ marginBottom: 'var(--space-4)', gap: 8 }}>
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => setParams({})}><Icon name="back" size={16} /> {t('All cheat sheets')}</button>
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => window.print()}><Icon name="print" size={16} /> {t('Print')}</button>
        </div>
        <div className="eyebrow">{tx('Cheat sheet {0} of {1}', k + 1, all.length)}</div>
        <h1 className="title-xl">{sheet.title}</h1>
        <article className="card cheat-body"><Markdown source={sheet.body} /></article>
        <div className="row between no-print" style={{ marginTop: 'var(--space-4)' }}>
          {k > 0 ? <button type="button" className="btn btn-neutral" onClick={() => setParams({ sheet: all[k - 1].id })}><Icon name="back" size={16} /> {all[k - 1].title}</button> : <span />}
          {k < all.length - 1 && <button type="button" className="btn btn-neutral" onClick={() => setParams({ sheet: all[k + 1].id })}>{all[k + 1].title} <Icon name="arrow" size={16} /></button>}
        </div>
      </div>
    );
  }

  return (
    <div className="page reference">
      <header style={{ marginBottom: 'var(--space-5)' }}>
        <div className="eyebrow">{t('Reference')}</div>
        <h1 className="title-xl">{t('Glossary and cheat sheets')}</h1>
      </header>
      <div className="practice-grid">
        <Glossary />
        <section className="card" aria-label={t('Cheat sheets')}>
          <b className="title-md">{tx('Cheat sheets · {0} pages to print', sheets.data?.sheets.length ?? '')}</b>
          <p className="hint" style={{ margin: '4px 0 12px' }}>{t('The book\'s Appendix A: a dense reference for the last weeks. Read one or two a day, next to the mock exams.')}</p>
          {sheets.error ? <ErrorBox error={sheets.error} onRetry={sheets.reload} /> : !sheets.data ? <Loading /> : (
            <div className="sheet-grid">
              {sheets.data.sheets.map((s) => <button key={s.id} type="button" className="sheet-tile" onClick={() => { setParams({ sheet: s.id }); window.scrollTo({ top: 0 }); }}><Icon name="book" size={16} />{s.title}</button>)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Glossary() {
  const { data, error, reload } = useApi<{ terms: Term[] }>('/glossary');
  const [params] = useSearchParams();
  const focus = params.get('term');
  const [q, setQ] = useState('');
  const lc = getLocale();
  const list = useMemo(() => {
    const f = fold(q.trim());
    return (data?.terms ?? []).filter((t) => !f || fold(t.en).includes(f) || fold(t.fr).includes(f) || fold(t.def?.[lc] ?? '').includes(f));
  }, [data, q, lc]);
  // Opened from the card of a term: scroll to it and mark it.
  useEffect(() => { if (focus && data) document.getElementById(`term-${focus}`)?.scrollIntoView({ block: 'center' }); }, [focus, data]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <section className="card" aria-label={t('English–French glossary')}>
      <b className="title-md row" style={{ gap: 8 }}><Icon name="lang" size={18} />{tx(' English ↔ French glossary · {0} terms', data.terms.length)}</b>
      <p className="hint" style={{ margin: '4px 0 0' }}>{t('Technical terms stay in English; the French equivalent is given for reference.')}</p>
      <label className="search-field" style={{ margin: '10px 0' }}><Icon name="search" size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Filter in English or in French…')} aria-label={t('Filter the glossary')} /></label>
      <ul className="gloss-list">
        {list.map((x) => (
          <li key={x.id} id={`term-${x.id}`} className={x.id === focus ? 'focus' : ''}>
            <div className="gloss-head"><b>{x.en}</b><span lang="fr" className="gloss-fr">{x.fr}</span><span className="gloss-ch">{x.module ? <Link to={`/app/modules/${x.module}`}>{x.chip ?? tx('Ch. {0}', x.chapter)}</Link> : _t('Ch. {0}', x.chapter)}</span></div>
            {x.def && <p>{x.def[lc]}</p>}
          </li>
        ))}
      </ul>
      {!list.length && <p className="hint">{tx('No term matches “{0}”.', q)}</p>}
    </section>
  );
}
