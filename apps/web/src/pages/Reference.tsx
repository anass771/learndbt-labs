import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { Markdown } from '../components/Markdown';
import { ErrorBox, Icon, Loading } from '../components/ui';

interface Term { en: string; fr: string; chapter: number; module: string | null }
interface Sheet { id: string; title: string; body: string }

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The book's appendices: the English–French glossary and the cheat sheets for the last weeks. */
export default function Reference() {
  const [params, setParams] = useSearchParams();
  const sheetId = params.get('sheet');
  const sheets = useApi<{ sheets: Sheet[] }>('/cheatsheets');
  const sheet = sheets.data?.sheets.find((s) => s.id === sheetId);
  useCrumbs(sheet ? [{ label: 'Glossary & cheat sheets', to: '/app/reference' }, { label: sheet.title }] : [{ label: 'Glossary & cheat sheets' }]);

  if (sheet) {
    const all = sheets.data!.sheets;
    const k = all.indexOf(sheet);
    return (
      <div className="page cheat">
        <div className="row between wrap no-print" style={{ marginBottom: 'var(--space-4)', gap: 8 }}>
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => setParams({})}><Icon name="back" size={16} /> All cheat sheets</button>
          <button type="button" className="btn btn-neutral btn-sm" onClick={() => window.print()}><Icon name="print" size={16} /> Print</button>
        </div>
        <div className="eyebrow">Cheat sheet {k + 1} of {all.length}</div>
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
        <div className="eyebrow">Reference</div>
        <h1 className="title-xl">Glossary and cheat sheets</h1>
      </header>
      <div className="practice-grid">
        <Glossary />
        <section className="card" aria-label="Cheat sheets">
          <b className="title-md">Cheat sheets · {sheets.data?.sheets.length ?? ''} pages to print</b>
          <p className="hint" style={{ margin: '4px 0 12px' }}>The book's Appendix A: a dense reference for the last weeks. Read one or two a day, next to the mock exams.</p>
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
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const f = fold(q.trim());
    return (data?.terms ?? []).filter((t) => !f || fold(t.en).includes(f) || fold(t.fr).includes(f));
  }, [data, q]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  return (
    <section className="card" aria-label="English–French glossary">
      <b className="title-md row" style={{ gap: 8 }}><Icon name="lang" size={18} /> English ↔ French glossary · {data.terms.length} terms</b>
      <label className="search-field" style={{ margin: '10px 0' }}><Icon name="search" size={16} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter in English or in French…" aria-label="Filter the glossary" /></label>
      <div className="gloss-wrap">
        <table className="gloss">
          <thead><tr><th scope="col">English</th><th scope="col">Français</th><th scope="col">First seen</th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.en}><td>{t.en}</td><td lang="fr">{t.fr}</td><td>{t.module ? <Link to={`/app/modules/${t.module}`}>Ch. {t.chapter}</Link> : `Ch. ${t.chapter}`}</td></tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="hint">No term matches “{q}”.</p>}
      </div>
    </section>
  );
}
