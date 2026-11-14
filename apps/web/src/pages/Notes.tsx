import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { del } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, Loading } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
interface H { id: number; lesson_id: string; quote: string; color: string; note: string | null; lesson_title: string | null; module_id: string | null; module_title: string | null }

/** Everything the learner marked: the passages highlighted in the lessons with their notes, and the notes of each lesson. */
export default function Notes() {
  useCrumbs([{ label: t('My notes') }]);
  const { data, error, reload } = useApi<{ highlights: H[] }>('/me/highlights');
  const notes = useApi<any>('/me/notes');
  const groups = useMemo(() => {
    const m = new Map<string, { title: string; items: H[] }>();
    for (const h of data?.highlights ?? []) {
      const k = h.module_id ?? '';
      if (!m.has(k)) m.set(k, { title: h.module_title ?? t('Other'), items: [] });
      m.get(k)!.items.push(h);
    }
    return [...m.values()];
  }, [data]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const hs = data.highlights;
  const lessonNotes = (notes.data?.notes ?? []) as any[];
  const exportMd = () => {
    const out = ['# My notes — LearnDBT Labs', ''];
    for (const g of groups) {
      out.push(`## ${g.title}`, '');
      for (const h of g.items) out.push(`> ${h.quote.replace(/\s*\n\s*/g, ' ')}`, '', ...(h.note ? [`**Note:** ${h.note}`, ''] : []), `_${h.lesson_title ?? h.lesson_id}_`, '');
    }
    if (lessonNotes.length) { out.push('## Lesson notes', ''); for (const n of lessonNotes) out.push(`### ${n.title ?? n.ref_id}`, '', n.body, ''); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/markdown' }));
    a.download = 'learndbt-notes.md'; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="page notes-page">
      <header className="row wrap" style={{ marginBottom: 'var(--space-5)', gap: 12 }}>
        <div className="grow">
          <div className="eyebrow">{t('Revision')}</div>
          <h1 className="title-xl">{t('My notes')}</h1>
          <p className="hint" style={{ margin: '4px 0 0' }}>{tx('{0} highlight{1} · {2} note{3}', hs.length, hs.length === 1 ? '' : 's', hs.filter((h) => h.note).length + lessonNotes.length, hs.filter((h) => h.note).length + lessonNotes.length === 1 ? '' : 's')}</p>
        </div>
        {(hs.length > 0 || lessonNotes.length > 0) && <button type="button" className="btn btn-secondary btn-sm" onClick={exportMd}><Icon name="file" size={14} /> {t('Export')}</button>}
      </header>
      {!hs.length && !lessonNotes.length && (
        <section className="card"><b className="title-md">{t('Nothing yet')}</b><p className="muted" style={{ margin: '6px 0 0' }}>{t('In a lesson, select a passage with the mouse: a small bar lets you highlight it or attach a note. Everything you mark is collected here, chapter by chapter.')}</p></section>
      )}
      {groups.map((g) => (
        <section key={g.title} className="card" style={{ marginBottom: 'var(--space-4)' }}>
          <div className="eyebrow">{g.title}</div>
          <ul className="hl-list">
            {g.items.map((h) => (
              <li key={h.id}>
                <blockquote className={`hl-quote ${h.color}`}>{h.quote}</blockquote>
                {h.note && <div className="hl-note"><Icon name="pin" size={13} /> {h.note}</div>}
                <div className="row hint" style={{ gap: 10 }}>
                  <Link to={`/app/lessons/${h.lesson_id}?hl=${h.id}`}>{tx('{0} · open the passage ', h.lesson_title ?? h.lesson_id)} <Icon name="arrow" size={12} /></Link>
                  <span className="grow" />
                  <button type="button" className="link-btn" onClick={async () => { await del(`/me/highlights/${h.id}`); reload(); }}>{t('Remove')}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {lessonNotes.length > 0 && (
        <section className="card">
          <div className="eyebrow">{t('Lesson notes')}</div>
          <ul className="hl-list">
            {lessonNotes.map((n) => (
              <li key={`${n.ref_type}-${n.ref_id}`}>
                <Link to={n.ref_type === 'lab' ? `/app/labs/${n.ref_id}` : n.ref_type === 'lesson' ? `/app/lessons/${n.ref_id}` : `/app/modules/${n.ref_id}`} style={{ fontWeight: 600 }}>{n.title ?? n.ref_id}</Link>
                <div className="muted" style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}>{n.body}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
