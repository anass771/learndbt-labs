import { useState } from 'react';
import { Link } from 'react-router-dom';
import { del, fmtDate, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { UserMarkdown } from '../../components/Markdown';
import { Empty, Loading, PageHead } from '../../components/ui';
import { askConfirm, askText } from '../../components/Dialogs';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
const FILTERS = [['reported', 'Reported'], ['hidden', 'Hidden'], ['all', t('All messages')]] as const;

/** Moderation of the public discussions: reported messages first, then hidden ones and the latest posts. */
export default function AdminDiscussions() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<string>('reported');
  const { data, reload } = useApi<any>(`/admin/discussions?filter=${filter}`);
  const act = (fn: () => Promise<unknown>, msg: string) => async () => { try { await fn(); toast(msg); reload(); } catch (e: any) { toast(e.message); } };
  const moderate = (id: number, action: string, reason?: string) => post(`/discussions/${id}/moderate`, { action, reason });
  return (
    <div className="page">
      <PageHead eyebrow={t('Discussions')} title={t('Questions and answers of the learners.')} lede={t('Messages are published immediately under each lesson and lab step. Review what learners report, hide what does not belong there, and answer questions directly from the course.')} />
      <div className="row wrap" role="tablist" aria-label={t('Filter')} style={{ marginBottom: 14, gap: 8 }}>
        {FILTERS.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={filter === v} className={`btn btn-sm ${filter === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(v)}>
            {l}{data?.counts && v !== 'all' ? ` (${data.counts[v]})` : data?.counts && v === 'all' ? ` (${data.counts.total})` : ''}
          </button>
        ))}
      </div>
      {!data ? <Loading /> : data.posts.length === 0 ? (
        <div className="card"><Empty title={filter === 'reported' ? t('No reported message') : filter === 'hidden' ? t('No hidden message') : t('No message yet')} icon="chat">{filter === 'reported' ? t('Everything is in order.') : t('Learners post from the Discussion section of each lesson and lab step.')}</Empty></div>
      ) : (
        <div className="stack">
          {data.posts.map((p: any) => (
            <article key={p.id} className="card tight" style={{ borderColor: p.reports ? 'var(--warning)' : undefined }}>
              <div className="discussion-meta">
                <strong>{p.author?.name ?? t('Deleted account')}</strong>
                {p.author_email && <span className="subtle">{p.author_email}</span>}
                <span className="subtle">· {fmtDate(p.created_at, true)}</span>
                <span className="badge outline">{p.parent_id ? t('Answer') : t('Question')}</span>
                {p.hidden && <span className="badge warning">{tx('Hidden{0}', p.hidden_reason ? ` — ${p.hidden_reason}` : '')}</span>}
                {p.reports > 0 && <span className="badge error">{tx('{0} report(s)', p.reports)}</span>}
                {p.pinned && <span className="badge accent">{t('Pinned answer')}</span>}
              </div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>{p.where.url ? <Link to={p.where.url}>{p.where.label}</Link> : <span className="muted">{tx('{0} (content removed)', p.where.label)}</span>}</div>
              <div className="discussion-post"><UserMarkdown source={p.body} /></div>
              {p.report_reasons.length > 0 && (
                <ul className="list-plain" style={{ fontSize: 12.5, margin: '8px 0 0' }}>
                  {p.report_reasons.map((r: any, i: number) => <li key={i} className="muted">{tx('Reported by {0} · {1}{2}', r.name ?? t('a deleted account'), fmtDate(r.created_at, true), r.reason ? ` — “${r.reason}”` : '')}</li>)}
                </ul>
              )}
              <div className="discussion-actions">
                {p.hidden
                  ? <button className="btn btn-secondary btn-sm" onClick={act(() => moderate(p.id, 'unhide'), t('Message restored'))}>{t('Restore')}</button>
                  : <button className="btn btn-secondary btn-sm" onClick={act(async () => { const r = await askText({ title: t('Hide this message'), label: t('Reason shown to the author (optional)'), confirmLabel: t('Hide') }); if (r === null) throw new Error(t('Cancelled')); await moderate(p.id, 'hide', r); }, t('Message hidden'))}>{t('Hide')}</button>}
                {p.reports > 0 && <button className="btn btn-ghost btn-sm" onClick={act(() => moderate(p.id, 'dismiss_reports'), t('Reports dismissed'))}>{t('Keep it (dismiss the reports)')}</button>}
                {user?.role === 'admin' && <button className="btn btn-ghost btn-sm" onClick={act(async () => { if (!(await askConfirm({ title: t('Delete this message permanently?'), confirmLabel: t('Delete'), tone: 'danger' }))) throw new Error(t('Cancelled')); await del(`/discussions/${p.id}`); }, t('Message deleted'))}>{t('Delete')}</button>}
                {p.where.url && <Link className="btn btn-ghost btn-sm" to={p.where.url}>{t('Answer in context →')}</Link>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
