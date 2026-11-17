import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { api, del, patch, post, timeAgo } from '../lib/api';
import { toast, useAuth } from '../lib/auth';
import { useLocale } from './Badge';
import { UserMarkdown } from './Markdown';
import { Icon } from './ui';
import { askConfirm, askText } from './Dialogs';

interface Author { id: number; name: string; role: string }
interface Post {
  id: number; parent_id: number | null; author: Author | null; body: string; created_at: string; edited_at: string | null;
  pinned: boolean; resolved: boolean; hidden: boolean; deleted: boolean; hidden_reason: string | null; mine: boolean; reported_by_me: boolean; reports?: number;
}
interface Thread extends Post { replies: Post[] }

const LANGS = [['sql', 'SQL'], ['jinja', 'Jinja / SQL'], ['yaml', 'YAML'], ['bash', 'Terminal'], ['python', 'Python'], ['text', 'Text / logs']] as const;

/** Interface texts, in the language chosen by the learner (Settings). */
const T = {
  fr: {
    intro: 'Commentaires visibles par tous les apprenants et formateurs. Utilisez un spoiler pour tout ce qui dévoile la solution.',
    add: 'Ajouter un commentaire', publish: 'Publier le commentaire', published: 'Commentaire publié',
    placeholder: 'Votre commentaire : ce que vous avez essayé, ce que vous attendiez, l’erreur obtenue… Vous pouvez coller une capture d’écran (Ctrl+V).',
    replyPlaceholder: 'Votre réponse…', postReply: 'Publier la réponse', loading: 'Chargement de la discussion…',
    empty: 'Aucun commentaire pour l’instant. Soyez le premier : quelqu’un se pose sûrement la même question.',
    deletedQ: 'Ce commentaire a été supprimé par son auteur.', deleted: 'Message supprimé.', hiddenMsg: 'Ce message a été masqué par un modérateur.',
    deletedAccount: 'Compte supprimé', you: ' (vous)', edited: ' · modifié', resolved: 'Résolu', pinned: 'Réponse épinglée', hidden: 'Masqué',
    reports: (n: number) => `${n} signalement(s)`, trainer: 'Formateur', team: 'Équipe LearnDBT', comment: 'Commentaire', answer: 'Réponse', by: 'de',
    reply: 'Répondre', markOpen: 'Marquer comme ouvert', markResolved: 'Marquer comme résolu', edit: 'Modifier', del: 'Supprimer', confirmDel: 'Supprimer ce message ?',
    report: 'Signaler', reportWhy: 'Pourquoi signalez-vous ce message ? (facultatif)', reportCancelled: 'Signalement annulé', reportThanks: 'Merci, un modérateur va examiner ce message.', reported: 'Signalé',
    pin: 'Épingler comme réponse', unpin: 'Désépingler', restore: 'Restaurer', hide: 'Masquer', hideWhy: 'Motif affiché à l’auteur (facultatif)', cancelled: 'Annulé',
    restored: 'Message restauré', hiddenDone: 'Message masqué', save: 'Enregistrer', cancel: 'Annuler', sending: 'Envoi…',
    write: 'Écrire', preview: 'Aperçu', formatting: 'Mise en forme', codeLang: 'Langage du code', codeBlock: 'Bloc de code', codeTitle: 'Insérer un bloc de code',
    inline: 'Code en ligne', spoilerTitle: 'Masquer une partie du message jusqu’au clic du lecteur', spoilerText: 'Contenu masqué, par exemple la solution',
    image: 'Image', imageTitle: 'Ajouter une image (vous pouvez aussi la coller avec Ctrl+V ou la glisser ici)', uploading: 'Envoi de l’image…',
    nothing: 'Rien à prévisualiser pour l’instant.', help: 'Markdown accepté · images : bouton, Ctrl+V ou glisser-déposer · Ctrl+Entrée pour envoyer', drop: 'Déposez l’image ici',
    badType: 'Formats acceptés : PNG, JPEG, GIF, WebP', tooBig: 'Image trop lourde (5 Mo maximum)',
  },
  en: {
    intro: 'Comments visible to every learner and trainer. Use a spoiler for anything that gives away the solution.',
    add: 'Add a comment', publish: 'Post the comment', published: 'Comment posted',
    placeholder: 'Your comment: what you tried, what you expected, the error you got… You can paste a screenshot (Ctrl+V).',
    replyPlaceholder: 'Your answer…', postReply: 'Post the answer', loading: 'Loading the discussion…',
    empty: 'No comment yet. Be the first — someone else is probably wondering too.',
    deletedQ: 'This comment was deleted by its author.', deleted: 'Message deleted.', hiddenMsg: 'This message was hidden by a moderator.',
    deletedAccount: 'Deleted account', you: ' (you)', edited: ' · edited', resolved: 'Resolved', pinned: 'Pinned answer', hidden: 'Hidden',
    reports: (n: number) => `${n} report(s)`, trainer: 'Trainer', team: 'LearnDBT team', comment: 'Comment', answer: 'Answer', by: 'by',
    reply: 'Reply', markOpen: 'Mark as open', markResolved: 'Mark as resolved', edit: 'Edit', del: 'Delete', confirmDel: 'Delete this message?',
    report: 'Report', reportWhy: 'Why are you reporting this message? (optional)', reportCancelled: 'Report cancelled', reportThanks: 'Thanks — a moderator will review this message.', reported: 'Reported',
    pin: 'Pin as the answer', unpin: 'Unpin', restore: 'Restore', hide: 'Hide', hideWhy: 'Reason shown to the author (optional)', cancelled: 'Cancelled',
    restored: 'Message restored', hiddenDone: 'Message hidden', save: 'Save', cancel: 'Cancel', sending: 'Sending…',
    write: 'Write', preview: 'Preview', formatting: 'Formatting', codeLang: 'Code language', codeBlock: 'Code block', codeTitle: 'Insert a code block',
    inline: 'Inline code', spoilerTitle: 'Hide part of the message until the reader clicks', spoilerText: 'Hidden content — e.g. the solution',
    image: 'Image', imageTitle: 'Add an image (you can also paste it with Ctrl+V or drop it here)', uploading: 'Uploading the image…',
    nothing: 'Nothing to preview yet.', help: 'Markdown supported · images: button, Ctrl+V or drag and drop · Ctrl+Enter to send', drop: 'Drop the image here',
    badType: 'Accepted formats: PNG, JPEG, GIF, WebP', tooBig: 'The image is too large (5 MB max)',
  },
};
type Txt = typeof T.fr;
const useT = (): Txt => T[useLocale()];

/**
 * Public comments for one lesson or one lab step. Everyone with an approved account reads and writes;
 * trainers and admins moderate. Messages accept Markdown, code blocks, spoilers and images.
 */
export function Discussion({ target, compact, onCount }: { target: string; compact?: boolean; onCount?: (n: number) => void }) {
  const t = useT();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [canModerate, setCanModerate] = useState(false);
  const [maxLength, setMaxLength] = useState(8000);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const headingId = useId();

  const load = () => api(`/discussions?target=${encodeURIComponent(target)}`).then((r) => {
    setThreads(r.threads); setCanModerate(r.can_moderate); setMaxLength(r.max_length);
    onCount?.(r.threads.filter((x: Thread) => !x.deleted && !x.hidden).length);
  }).catch((e) => setError(e.message));
  useEffect(() => { setThreads(null); setAsking(false); load(); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const ask = async (body: string) => { await post('/discussions', { target, body }); setAsking(false); await load(); toast(t.published); };
  const count = threads?.filter((x) => !x.deleted && !x.hidden).length ?? 0;

  return (
    <section className={`discussion ${compact ? 'compact' : ''}`} aria-labelledby={headingId}>
      <div className="discussion-head">
        <div>
          <h2 id={headingId} className={compact ? 'discussion-title sm' : 'discussion-title'}><Icon name="chat" size={compact ? 15 : 18} /> Discussion {threads && <span className="badge">{count}</span>}</h2>
          <p className="hint">{t.intro}</p>
        </div>
        {!asking && <button className={`btn btn-secondary ${compact ? 'btn-sm' : ''}`} onClick={() => setAsking(true)}><Icon name="plus" size={14} /> {t.add}</button>}
      </div>
      {asking && <Composer maxLength={maxLength} submitLabel={t.publish} placeholder={t.placeholder} onSubmit={ask} onCancel={() => setAsking(false)} autoFocus />}
      {error && <div className="alert error">{error}</div>}
      {!threads && !error && <div className="hint row"><span className="spinner" /> {t.loading}</div>}
      {threads?.length === 0 && !asking && <p className="discussion-empty">{t.empty}</p>}
      <ul className="discussion-list">
        {threads?.map((x) => <ThreadItem key={x.id} thread={x} target={target} canModerate={canModerate} maxLength={maxLength} reload={load} />)}
      </ul>
    </section>
  );
}

function ThreadItem({ thread, target, canModerate, maxLength, reload }: { thread: Thread; target: string; canModerate: boolean; maxLength: number; reload: () => Promise<void> }) {
  const t = useT();
  const [replying, setReplying] = useState(false);
  const reply = async (body: string) => { await post('/discussions', { target, parent_id: thread.id, body }); setReplying(false); await reload(); };
  return (
    <li className={`discussion-thread ${thread.resolved ? 'resolved' : ''}`}>
      <PostView post={thread} isQuestion canModerate={canModerate} maxLength={maxLength} reload={reload} onReply={() => setReplying(true)} />
      {(thread.replies.length > 0 || replying) && (
        <ul className="discussion-replies">
          {thread.replies.map((r) => <li key={r.id}><PostView post={r} canModerate={canModerate} maxLength={maxLength} reload={reload} onReply={() => setReplying(true)} /></li>)}
          {replying && <li><Composer maxLength={maxLength} submitLabel={t.postReply} placeholder={t.replyPlaceholder} onSubmit={reply} onCancel={() => setReplying(false)} autoFocus /></li>}
        </ul>
      )}
    </li>
  );
}

function PostView({ post: p, isQuestion, canModerate, maxLength, reload, onReply }: { post: Post; isQuestion?: boolean; canModerate: boolean; maxLength: number; reload: () => Promise<void>; onReply: () => void }) {
  const t = useT();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const act = (fn: () => Promise<unknown>, done?: string) => async () => {
    try { await fn(); await reload(); if (done) toast(done); } catch (e: any) { toast(e.message); }
  };
  if (p.deleted) {
    return <div className="discussion-post deleted"><p className="hint"><Icon name="x" size={12} /> {isQuestion ? t.deletedQ : t.deleted}</p></div>;
  }
  if (p.hidden && !p.body) {
    return <div className="discussion-post deleted"><p className="hint">{t.hiddenMsg}</p></div>;
  }
  const name = p.author?.name ?? t.deletedAccount;
  const role = p.author?.role === 'trainer' ? t.trainer : p.author?.role === 'admin' ? t.team : null;
  const moderate = (action: string, reason?: string) => post(`/discussions/${p.id}/moderate`, { action, reason });
  return (
    <article className={`discussion-post ${p.pinned ? 'pinned' : ''} ${p.hidden ? 'is-hidden' : ''}`} aria-label={`${isQuestion ? t.comment : t.answer} ${t.by} ${name}`}>
      <header className="discussion-meta">
        <span className="avatar sm" aria-hidden="true">{name[0]?.toUpperCase()}</span>
        <strong>{name}{p.mine && <span className="muted">{t.you}</span>}</strong>
        {role && <span className="badge primary">{role}</span>}
        <span className="muted" title={p.created_at}>{timeAgo(p.created_at)}{p.edited_at && t.edited}</span>
        {isQuestion && p.resolved && <span className="badge success"><Icon name="check" size={11} /> {t.resolved}</span>}
        {p.pinned && <span className="badge accent"><Icon name="pin" size={11} /> {t.pinned}</span>}
        {p.hidden && <span className="badge warning">{t.hidden}{p.hidden_reason ? ` — ${p.hidden_reason}` : ''}</span>}
        {canModerate && !!p.reports && <span className="badge error">{t.reports(p.reports)}</span>}
      </header>
      {editing
        ? <Composer initial={p.body} maxLength={maxLength} submitLabel={t.save} onSubmit={async (body) => { await patch(`/discussions/${p.id}`, { body }); setEditing(false); await reload(); }} onCancel={() => setEditing(false)} autoFocus />
        : <UserMarkdown source={p.body} />}
      {!editing && (
        <div className="discussion-actions">
          <button className="link-btn" onClick={onReply}><Icon name="reply" size={13} /> {t.reply}</button>
          {isQuestion && (p.mine || canModerate) && <button className="link-btn" onClick={act(() => post(`/discussions/${p.id}/resolve`, { resolved: !p.resolved }))}>{p.resolved ? t.markOpen : t.markResolved}</button>}
          {p.mine && <button className="link-btn" onClick={() => setEditing(true)}>{t.edit}</button>}
          {(p.mine || user?.role === 'admin') && <button className="link-btn danger" onClick={act(async () => { if (await askConfirm({ title: t.confirmDel, confirmLabel: t.del, tone: 'danger' })) await del(`/discussions/${p.id}`); }, undefined)}>{t.del}</button>}
          {!p.mine && !p.reported_by_me && <button className="link-btn" onClick={act(async () => {
            const reason = await askText({ title: t.report, label: t.reportWhy, multiline: true, confirmLabel: t.report });
            if (reason === null) throw new Error(t.reportCancelled);
            await post(`/discussions/${p.id}/report`, { reason });
          }, t.reportThanks)}>{t.report}</button>}
          {!p.mine && p.reported_by_me && <span className="hint">{t.reported}</span>}
          {canModerate && !isQuestion && <button className="link-btn" onClick={act(() => moderate(p.pinned ? 'unpin' : 'pin'))}>{p.pinned ? t.unpin : t.pin}</button>}
          {canModerate && (p.hidden
            ? <button className="link-btn" onClick={act(() => moderate('unhide'), t.restored)}>{t.restore}</button>
            : <button className="link-btn" onClick={act(async () => { const r = await askText({ title: t.hide, label: t.hideWhy, confirmLabel: t.hide }); if (r === null) throw new Error(t.cancelled); await moderate('hide', r); }, t.hiddenDone)}>{t.hide}</button>)}
        </div>
      )}
    </article>
  );
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 1920;

const readAsDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** Large photos and screenshots are resized in the browser (max 1920 px) before upload; GIFs are kept animated. */
async function prepareImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.86));
  return out && out.size < file.size ? out : file;
}

/** Message editor: Markdown with buttons for code blocks, inline code, spoilers and images, and a preview. */
export function Composer({ initial = '', placeholder, submitLabel, maxLength, onSubmit, onCancel, autoFocus }: {
  initial?: string; placeholder?: string; submitLabel: string; maxLength: number;
  onSubmit: (body: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean;
}) {
  const t = useT();
  const [body, setBody] = useState(initial);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [lang, setLang] = useState('sql');
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const selection = useRef<[number, number] | null>(null);
  const seq = useRef(0);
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

  /** Inserts a placeholder at the cursor, uploads the image, then replaces the placeholder with the image. */
  const addImages = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    setTab('write');
    for (const f of images) {
      if (!IMAGE_TYPES.includes(f.type)) { toast(t.badType); continue; }
      const marker = `![${t.uploading}](uploading-${++seq.current})`;
      const el = ref.current;
      const s = el?.selectionStart ?? body.length; const e = el?.selectionEnd ?? body.length;
      setBody((prev) => {
        const pos = Math.min(s, prev.length);
        const before = prev.slice(0, pos); const after = prev.slice(Math.min(e, prev.length));
        const pre = before && !before.endsWith('\n') ? '\n' : '';
        return `${before}${pre}${marker}\n${after}`;
      });
      setUploads((n) => n + 1);
      try {
        const blob = await prepareImage(f);
        if (blob.size > MAX_BYTES) throw new Error(t.tooBig);
        const r = await post<{ url: string }>('/discussions/images', { data: await readAsDataUrl(blob) });
        const alt = (f.name && !/^image\.\w+$/.test(f.name) ? f.name.replace(/\.\w+$/, '') : 'image').replace(/[[\]]/g, '');
        setBody((prev) => prev.replace(marker, `![${alt}](${r.url})`));
      } catch (err: any) {
        setBody((prev) => prev.replace(`${marker}\n`, '').replace(marker, ''));
        toast(err.message);
      } finally { setUploads((n) => n - 1); }
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addImages(files); }
  };
  const onDrop = (e: DragEvent) => {
    setDragging(false);
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); addImages(files); }
  };

  const submit = async () => {
    if (!body.trim() || busy || uploads) return;
    setBusy(true);
    try { await onSubmit(body); setBody(''); setTab('write'); } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const tooLong = body.length > maxLength;
  return (
    <div className={`composer ${dragging ? 'dragging' : ''}`} onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }} onDrop={onDrop}>
      <div className="composer-bar" role="toolbar" aria-label={t.formatting}>
        <div role="tablist" className="composer-tabs">
          <button role="tab" aria-selected={tab === 'write'} onClick={() => setTab('write')}>{t.write}</button>
          <button role="tab" aria-selected={tab === 'preview'} onClick={() => setTab('preview')}>{t.preview}</button>
        </div>
        <span className="grow" />
        <label className="sr-only" htmlFor={`${id}-lang`}>{t.codeLang}</label>
        <select id={`${id}-lang`} className="composer-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" className="composer-tool" onClick={codeBlock} title={t.codeTitle}><Icon name="code" size={14} /> {t.codeBlock}</button>
        <button type="button" className="composer-tool" onClick={() => wrap('`', '`', 'code')} title={t.inline} aria-label={t.inline}>{'`x`'}</button>
        <button type="button" className="composer-tool" onClick={() => wrap('\n:::spoiler\n', '\n:::\n', t.spoilerText)} title={t.spoilerTitle}><Icon name="eye" size={14} /> Spoiler</button>
        <button type="button" className="composer-tool" onClick={() => file.current?.click()} title={t.imageTitle}><Icon name="image" size={14} /> {t.image}</button>
        <input ref={file} type="file" accept={IMAGE_TYPES.join(',')} multiple hidden onChange={(e) => { addImages([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </div>
      {tab === 'write'
        ? <textarea ref={ref} id={id} className="textarea composer-input" value={body} onChange={(e) => setBody(e.target.value)} placeholder={placeholder} aria-label={placeholder ?? 'Message'}
            onPaste={onPaste} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); } }} />
        : <div className="composer-preview">{body.trim() ? <UserMarkdown source={body} /> : <p className="hint">{t.nothing}</p>}</div>}
      {dragging && <div className="composer-drop" aria-hidden="true"><Icon name="image" size={22} /> {t.drop}</div>}
      <div className="composer-foot">
        <span className={`hint ${tooLong ? 'error-text' : ''}`}>{uploads ? <><span className="spinner" style={{ width: 11, height: 11 }} /> {t.uploading}</> : t.help}{body.length > maxLength * 0.8 ? ` · ${body.length}/${maxLength}` : ''}</span>
        <span className="grow" />
        {onCancel && <button className="btn btn-ghost btn-sm" onClick={onCancel}>{t.cancel}</button>}
        <button className="btn btn-primary btn-sm" disabled={!body.trim() || busy || tooLong || uploads > 0} onClick={submit}>{busy ? t.sending : submitLabel}</button>
      </div>
    </div>
  );
}
