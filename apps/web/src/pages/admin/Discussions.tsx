import { useState } from 'react';
import { Link } from 'react-router-dom';
import { del, fmtDate, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { UserMarkdown } from '../../components/Markdown';
import { Empty, Loading, PageHead } from '../../components/ui';
import { askConfirm, askText } from '../../components/Dialogs';

const FILTERS = [['reported', 'Reported'], ['hidden', 'Hidden'], ['all', 'All messages']] as const;

/** Moderation of the public discussions: reported messages first, then hidden ones and the latest posts. */
export default function AdminDiscussions() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<string>('reported');
  const { data, reload } = useApi<any>(`/admin/discussions?filter=${filter}`);
  const act = (fn: () => Promise<unknown>, msg: string) => async () => { try { await fn(); toast(msg); reload(); } catch (e: any) { toast(e.message); } };
  const moderate = (id: number, action: string, reason?: string) => post(`/discussions/${id}/moderate`, { action, reason });
  return (
    <div className="page">
      <PageHead eyebrow="Discussions" title="Questions and answers of the learners." lede="Messages are published immediately under each lesson and lab step. Review what learners report, hide what does not belong there, and answer questions directly from the course." />
      <div className="row wrap" role="tablist" aria-label="Filter" style={{ marginBottom: 14, gap: 8 }}>
        {FILTERS.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={filter === v} className={`btn btn-sm ${filter === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(v)}>
            {l}{data?.counts && v !== 'all' ? ` (${data.counts[v]})` : data?.counts && v === 'all' ? ` (${data.counts.total})` : ''}
          </button>
        ))}
      </div>
      {!data ? <Loading /> : data.posts.length === 0 ? (
        <div className="card"><Empty title={filter === 'reported' ? 'No reported message' : filter === 'hidden' ? 'No hidden message' : 'No message yet'} icon="chat">{filter === 'reported' ? 'Everything is in order.' : 'Learners post from the Discussion section of each lesson and lab step.'}</Empty></div>
      ) : (
        <div className="stack">
          {data.posts.map((p: any) => (
            <article key={p.id} className="card tight" style={{ borderColor: p.reports ? 'var(--warning)' : undefined }}>
              <div className="discussion-meta">
                <strong>{p.author?.name ?? 'Deleted account'}</strong>
                {p.author_email && <span className="subtle">{p.author_email}</span>}
                <span className="subtle">· {fmtDate(p.created_at, true)}</span>
                <span className="badge outline">{p.parent_id ? 'Answer' : 'Question'}</span>
                {p.hidden && <span className="badge warning">Hidden{p.hidden_reason ? ` — ${p.hidden_reason}` : ''}</span>}
                {p.reports > 0 && <span className="badge error">{p.reports} report(s)</span>}
                {p.pinned && <span className="badge accent">Pinned answer</span>}
              </div>
              <div style={{ fontSize: 13, marginBottom: 8 }}>{p.where.url ? <Link to={p.where.url}>{p.where.label}</Link> : <span className="muted">{p.where.label} (content removed)</span>}</div>
              <div className="discussion-post"><UserMarkdown source={p.body} /></div>
              {p.report_reasons.length > 0 && (
                <ul className="list-plain" style={{ fontSize: 12.5, margin: '8px 0 0' }}>
                  {p.report_reasons.map((r: any, i: number) => <li key={i} className="muted">Reported by {r.name ?? 'a deleted account'} · {fmtDate(r.created_at, true)}{r.reason ? ` — “${r.reason}”` : ''}</li>)}
                </ul>
              )}
              <div className="discussion-actions">
                {p.hidden
                  ? <button className="btn btn-secondary btn-sm" onClick={act(() => moderate(p.id, 'unhide'), 'Message restored')}>Restore</button>
                  : <button className="btn btn-secondary btn-sm" onClick={act(async () => { const r = await askText({ title: 'Hide this message', label: 'Reason shown to the author (optional)', confirmLabel: 'Hide' }); if (r === null) throw new Error('Cancelled'); await moderate(p.id, 'hide', r); }, 'Message hidden')}>Hide</button>}
                {p.reports > 0 && <button className="btn btn-ghost btn-sm" onClick={act(() => moderate(p.id, 'dismiss_reports'), 'Reports dismissed')}>Keep it (dismiss the reports)</button>}
                {user?.role === 'admin' && <button className="btn btn-ghost btn-sm" onClick={act(async () => { if (!(await askConfirm({ title: 'Delete this message permanently?', confirmLabel: 'Delete', tone: 'danger' }))) throw new Error('Cancelled'); await del(`/discussions/${p.id}`); }, 'Message deleted')}>Delete</button>}
                {p.where.url && <Link className="btn btn-ghost btn-sm" to={p.where.url}>Answer in context →</Link>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
