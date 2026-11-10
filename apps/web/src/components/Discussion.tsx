import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { api, del, patch, post, timeAgo } from '../lib/api';
import { toast, useAuth } from '../lib/auth';
import { UserMarkdown } from './Markdown';
import { Icon } from './ui';

interface Author { id: number; name: string; role: string }
interface Post {
  id: number; parent_id: number | null; author: Author | null; body: string; created_at: string; edited_at: string | null;
  pinned: boolean; resolved: boolean; hidden: boolean; deleted: boolean; hidden_reason: string | null; mine: boolean; reported_by_me: boolean; reports?: number;
}
interface Thread extends Post { replies: Post[] }

const LANGS = [['sql', 'SQL'], ['jinja', 'Jinja / SQL'], ['yaml', 'YAML'], ['bash', 'Terminal'], ['python', 'Python'], ['text', 'Text / logs']] as const;

/**
 * Public questions & answers for one lesson or one lab step. Everyone with an approved account reads
 * and writes; trainers and admins moderate. Messages accept Markdown, code blocks and spoilers.
 */
export function Discussion({ target, compact, onCount }: { target: string; compact?: boolean; onCount?: (n: number) => void }) {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [canModerate, setCanModerate] = useState(false);
  const [maxLength, setMaxLength] = useState(8000);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();

  const load = () => api(`/discussions?target=${encodeURIComponent(target)}`).then((r) => {
    setThreads(r.threads); setCanModerate(r.can_moderate); setMaxLength(r.max_length);
    onCount?.(r.threads.filter((t: Thread) => !t.deleted && !t.hidden).length);
  }).catch((e) => setError(e.message));
  useEffect(() => { setThreads(null); setAsking(false); load(); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = async (body: string) => { await post('/discussions', { target, body }); setAsking(false); await load(); toast('Question published'); };
  const count = threads?.filter((t) => !t.deleted && !t.hidden).length ?? 0;

  return (
    <section className={`discussion ${compact ? 'compact' : ''}`} aria-labelledby={headingId}>
      <div className="discussion-head">
        <div>
          <h2 id={headingId} className={compact ? 'discussion-title sm' : 'discussion-title'}><Icon name="chat" size={compact ? 15 : 18} /> Discussion {threads && <span className="badge">{count}</span>}</h2>
          <p className="hint">Questions and answers visible to every learner and trainer. Use a spoiler for anything that gives away the solution.</p>
        </div>
        {!asking && <button className={`btn btn-secondary ${compact ? 'btn-sm' : ''}`} onClick={() => setAsking(true)}><Icon name="plus" size={14} /> Ask a question</button>}
      </div>
      {asking && <Composer target={target} maxLength={maxLength} submitLabel="Publish the question" placeholder="Describe what you tried, what you expected and the error you got…" onSubmit={ask} onCancel={() => setAsking(false)} autoFocus />}
      {error && <div className="alert error">{error}</div>}
      {!threads && !error && <div className="hint row"><span className="spinner" /> Loading the discussion…</div>}
      {threads?.length === 0 && !asking && <p className="discussion-empty">No question yet. Be the first to ask — someone else is probably wondering too.</p>}
      <ul className="discussion-list">
        {threads?.map((t) => <ThreadItem key={t.id} thread={t} target={target} canModerate={canModerate} maxLength={maxLength} reload={load} />)}
      </ul>
    </section>
  );
}

function ThreadItem({ thread, target, canModerate, maxLength, reload }: { thread: Thread; target: string; canModerate: boolean; maxLength: number; reload: () => Promise<void> }) {
  const [replying, setReplying] = useState(false);
  const reply = async (body: string) => { await post('/discussions', { target, parent_id: thread.id, body }); setReplying(false); await reload(); };
  return (
    <li className={`discussion-thread ${thread.resolved ? 'resolved' : ''}`}>
      <PostView post={thread} isQuestion canModerate={canModerate} maxLength={maxLength} reload={reload} onReply={() => setReplying(true)} />
      {(thread.replies.length > 0 || replying) && (
        <ul className="discussion-replies">
          {thread.replies.map((r) => <li key={r.id}><PostView post={r} canModerate={canModerate} maxLength={maxLength} reload={reload} onReply={() => setReplying(true)} /></li>)}
          {replying && <li><Composer target={target} maxLength={maxLength} submitLabel="Post the answer" placeholder="Your answer…" onSubmit={reply} onCancel={() => setReplying(false)} autoFocus /></li>}
        </ul>
      )}
    </li>
  );
}

const roleBadge = (role?: string) => (role === 'trainer' ? <span className="badge primary">Trainer</span> : role === 'admin' ? <span className="badge primary">LearnDBT team</span> : null);

function PostView({ post: p, isQuestion, canModerate, maxLength, reload, onReply }: { post: Post; isQuestion?: boolean; canModerate: boolean; maxLength: number; reload: () => Promise<void>; onReply: () => void }) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const act = (fn: () => Promise<unknown>, done?: string) => async () => {
    try { await fn(); await reload(); if (done) toast(done); } catch (e: any) { toast(e.message); }
  };
  if (p.deleted) {
    return <div className="discussion-post deleted"><p className="hint"><Icon name="x" size={12} /> {isQuestion ? 'This question was deleted by its author.' : 'Message deleted.'}</p></div>;
  }
  if (p.hidden && !p.body) {
    return <div className="discussion-post deleted"><p className="hint">This message was hidden by a moderator.</p></div>;
  }
  const name = p.author?.name ?? 'Deleted account';
  const moderate = (action: string, reason?: string) => post(`/discussions/${p.id}/moderate`, { action, reason });
  return (
    <article className={`discussion-post ${p.pinned ? 'pinned' : ''} ${p.hidden ? 'is-hidden' : ''}`} aria-label={`${isQuestion ? 'Question' : 'Answer'} by ${name}`}>
      <header className="discussion-meta">
        <span className="avatar sm" aria-hidden="true">{name[0]?.toUpperCase()}</span>
        <strong>{name}{p.mine && <span className="muted"> (you)</span>}</strong>
        {roleBadge(p.author?.role)}
        <span className="muted" title={p.created_at}>{timeAgo(p.created_at)}{p.edited_at && ' · edited'}</span>
        {isQuestion && p.resolved && <span className="badge success"><Icon name="check" size={11} /> Resolved</span>}
        {p.pinned && <span className="badge accent"><Icon name="pin" size={11} /> Pinned answer</span>}
        {p.hidden && <span className="badge warning">Hidden{p.hidden_reason ? ` — ${p.hidden_reason}` : ''}</span>}
        {canModerate && !!p.reports && <span className="badge error">{p.reports} report(s)</span>}
      </header>
      {editing
        ? <Composer initial={p.body} maxLength={maxLength} submitLabel="Save" onSubmit={async (body) => { await patch(`/discussions/${p.id}`, { body }); setEditing(false); await reload(); }} onCancel={() => setEditing(false)} autoFocus />
        : <UserMarkdown source={p.body} />}
      {!editing && (
        <div className="discussion-actions">
          <button className="link-btn" onClick={onReply}><Icon name="reply" size={13} /> Reply</button>
          {isQuestion && (p.mine || canModerate) && <button className="link-btn" onClick={act(() => post(`/discussions/${p.id}/resolve`, { resolved: !p.resolved }))}>{p.resolved ? 'Mark as open' : 'Mark as resolved'}</button>}
          {p.mine && <button className="link-btn" onClick={() => setEditing(true)}>Edit</button>}
          {(p.mine || user?.role === 'admin') && <button className="link-btn danger" onClick={act(async () => { if (confirm('Delete this message?')) await del(`/discussions/${p.id}`); }, undefined)}>Delete</button>}
          {!p.mine && !p.reported_by_me && <button className="link-btn" onClick={act(async () => {
            const reason = prompt('Why are you reporting this message? (optional)');
            if (reason === null) throw new Error('Report cancelled');
            await post(`/discussions/${p.id}/report`, { reason });
          }, 'Thanks — a moderator will review this message.')}>Report</button>}
          {!p.mine && p.reported_by_me && <span className="hint">Reported</span>}
          {canModerate && !isQuestion && <button className="link-btn" onClick={act(() => moderate(p.pinned ? 'unpin' : 'pin'))}>{p.pinned ? 'Unpin' : 'Pin as the answer'}</button>}
          {canModerate && (p.hidden
            ? <button className="link-btn" onClick={act(() => moderate('unhide'), 'Message restored')}>Restore</button>
            : <button className="link-btn" onClick={act(async () => { const r = prompt('Reason shown to the author (optional)'); if (r === null) throw new Error('Cancelled'); await moderate('hide', r); }, 'Message hidden')}>Hide</button>)}
        </div>
      )}
    </article>
  );
}

/** Message editor: Markdown with buttons to insert a code block, inline code or a spoiler, and a preview. */
export function Composer({ initial = '', placeholder, submitLabel, maxLength, onSubmit, onCancel, autoFocus }: {
  target?: string; initial?: string; placeholder?: string; submitLabel: string; maxLength: number;
  onSubmit: (body: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean;
}) {
  const [body, setBody] = useState(initial);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [lang, setLang] = useState('sql');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<[number, number] | null>(null);
  const id = useId();
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);
  // Selects the inserted placeholder right after the render, so that typing replaces it.
  useLayoutEffect(() => {
    const el = ref.current; const sel = selection.current;
    if (el && sel) { selection.current = null; el.focus(); el.setSelectionRange(sel[0], sel[1]); }
  }, [body, tab]);

  /** Wraps the selection (or inserts a placeholder) and puts the cursor inside. */
  const wrap = (before: string, after: string, placeholderText: string) => {
    const el = ref.current; if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = body.slice(s, e) || placeholderText;
    const needsNl = before.startsWith('\n') && (s === 0 || body[s - 1] === '\n');
    const b = needsNl ? before.slice(1) : before;
    const next = body.slice(0, s) + b + selected + after + body.slice(e);
    selection.current = [s + b.length, s + b.length + selected.length];
    setBody(next); setTab('write');
  };
  const codeBlock = () => wrap(`\n\`\`\`${lang}\n`, '\n```\n', lang === 'bash' ? 'dbt build --select my_model' : lang === 'yaml' ? 'models:\n  - name: my_model' : lang === 'text' ? 'paste the error here' : 'select * from {{ ref(\'my_model\') }}');
  const submit = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    try { await onSubmit(body); setBody(''); setTab('write'); } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const tooLong = body.length > maxLength;
  return (
    <div className="composer">
      <div className="composer-bar" role="toolbar" aria-label="Formatting">
        <div role="tablist" className="composer-tabs">
          <button role="tab" aria-selected={tab === 'write'} onClick={() => setTab('write')}>Write</button>
          <button role="tab" aria-selected={tab === 'preview'} onClick={() => setTab('preview')}>Preview</button>
        </div>
        <span className="grow" />
        <label className="sr-only" htmlFor={`${id}-lang`}>Code language</label>
        <select id={`${id}-lang`} className="composer-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" className="composer-tool" onClick={codeBlock} title="Insert a code block"><Icon name="code" size={14} /> Code block</button>
        <button type="button" className="composer-tool" onClick={() => wrap('`', '`', 'code')} title="Inline code">{'`x`'}</button>
        <button type="button" className="composer-tool" onClick={() => wrap('\n:::spoiler\n', '\n:::\n', 'Hidden content — e.g. the solution')} title="Hide part of the message until the reader clicks"><Icon name="eye" size={14} /> Spoiler</button>
      </div>
      {tab === 'write'
        ? <textarea ref={ref} id={id} className="textarea composer-input" value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} aria-label={placeholder ?? 'Message'}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } }} />
        : <div className="composer-preview">{body.trim() ? <UserMarkdown source={body} /> : <p className="hint">Nothing to preview yet.</p>}</div>}
      <div className="composer-foot">
        <span className={`hint ${tooLong ? 'error-text' : ''}`}>Markdown supported · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to send{body.length > maxLength * 0.8 ? ` · ${body.length}/${maxLength}` : ''}</span>
        <span className="grow" />
        {onCancel && <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>}
        <button className="btn btn-primary btn-sm" disabled={!body.trim() || busy || tooLong} onClick={submit}>{busy ? 'Sending…' : submitLabel}</button>
      </div>
    </div>
  );
}
