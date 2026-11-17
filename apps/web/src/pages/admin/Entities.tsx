import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, del, post, put, fmtDate } from '../../lib/api';
import { toast } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Markdown } from '../../components/Markdown';
import { Empty, Eyebrow, Icon, Loading, PageHead } from '../../components/ui';
import { askConfirm } from '../../components/Dialogs';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
interface Field { name: string; type: string; label?: string; options?: string[]; ref?: string; required?: boolean }
interface Meta { label: string; fields: Field[]; relations: Record<string, string>; list: string[]; filter: string | null; versioned: boolean }

function useMeta() {
  const { data } = useApi<{ entities: Record<string, Meta> }>('/admin/meta');
  return data?.entities;
}

export function EntityList() {
  const { entity = '' } = useParams();
  const meta = useMeta()?.[entity];
  const { data, error } = useApi<any>(`/admin/${entity}`);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const items = useMemo(() => (data?.items ?? []).filter((it: any) => (!filter || it[meta?.filter ?? ''] === filter) && (!q || JSON.stringify(it).toLowerCase().includes(q.toLowerCase()))), [data, q, filter, meta]);
  if (error) return <div className="page"><div className="alert error">{error.message}</div></div>;
  if (!meta || !data) return <Loading />;
  const filterValues = meta.filter ? [...new Set<string>(data.items.map((i: any) => i[meta.filter!]).filter(Boolean))] : [];
  return (
    <div className="page">
      <PageHead eyebrow={`${meta.label} management`} title={meta.label} lede={meta.versioned ? t('Each save keeps the previous version — restorable at any time.') : undefined}
        actions={<Link className="btn btn-primary" to={`/admin/${entity}/new`}><Icon name="plus" size={15} /> {t('New')}</Link>} />
      <div className="row" style={{ marginBottom: 14 }}>
        <input className="input" style={{ maxWidth: 320 }} placeholder={t('Search…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Search')} />
        {meta.filter && <select className="select" style={{ maxWidth: 260 }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t('Filter by {0}', meta.filter)}><option value="">{t('All')} {meta.filter.replace('_id', 's')}</option>{filterValues.map((v) => <option key={v} value={v}>{v}</option>)}</select>}
        <span className="muted" style={{ fontSize: 13 }}>{tx('{0} item(s)', items.length)}</span>
      </div>
      <div className="card flush">
        {items.length ? (
          <table className="table">
            <thead><tr>{meta.list.map((c) => <th key={c}>{c.replace(/_/g, ' ')}</th>)}{meta.versioned && <th>{t('version')}</th>}<th /></tr></thead>
            <tbody>{items.map((it: any) => (
              <tr key={it.id} className="clickable">
                {meta.list.map((c) => <td key={c} style={{ maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c === 'id' ? <Link to={`/admin/${entity}/${it.id}`} className="mono" style={{ fontSize: 12.5 }}>{it.id}</Link> : String(it[c] ?? '—')}</td>)}
                {meta.versioned && <td className="num muted">v{it.version}</td>}
                <td style={{ textAlign: 'right' }}><Link className="btn btn-sm btn-secondary" to={`/admin/${entity}/${it.id}`}>{t('Edit')}</Link></td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title={t('Nothing here yet')} />}
      </div>
    </div>
  );
}

function RefSelect({ entity, value, onChange, multiple, id }: { entity: string; value: any; onChange: (v: any) => void; multiple?: boolean; id: string }) {
  const { data } = useApi<any>(`/admin/${entity}`);
  const items = data?.items ?? [];
  if (multiple) {
    const set = new Set<string>(value ?? []);
    return (
      <div className="row wrap" style={{ gap: 6, maxHeight: 180, overflowY: 'auto', padding: 4, border: '1px solid var(--border)', borderRadius: 8 }} id={id}>
        {items.map((i: any) => <button key={i.id} type="button" className={`chip ${set.has(i.id) ? 'on' : ''}`} style={{ fontSize: 12, padding: '3px 9px' }} onClick={() => { const x = new Set(set); if (x.has(i.id)) x.delete(i.id); else x.add(i.id); onChange([...x]); }}>{i.id}</button>)}
      </div>
    );
  }
  return <select id={id} className="select" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}><option value="">—</option>{items.map((i: any) => <option key={i.id} value={i.id}>{i.id} {i.title || i.name ? `— ${i.title ?? i.name}` : ''}</option>)}</select>;
}

export function EntityEdit() {
  const { entity = '', id = '' } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const meta = useMeta()?.[entity];
  const [item, setItem] = useState<any>(null);
  const [jsonText, setJsonText] = useState<Record<string, string>>({});
  const [versions, setVersions] = useState<any[]>([]);
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState('');
  const load = () => {
    if (isNew) { setItem({}); return; }
    api(`/admin/${entity}/${id}`).then((r) => { setItem(r.item); setJsonText({}); }).catch((e) => setErr(e.message));
    api(`/admin/${entity}/${id}/versions`).then((r) => setVersions(r.versions)).catch(() => {});
  };
  useEffect(load, [entity, id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!meta || !item) return err ? <div className="page"><div className="alert error">{err}</div></div> : <Loading />;

  const set = (k: string, v: any) => setItem({ ...item, [k]: v });
  const save = async () => {
    setErr('');
    const body = { ...item };
    for (const [k, txt] of Object.entries(jsonText)) { try { body[k] = JSON.parse(txt); } catch { setErr(`${k}: invalid JSON`); return; } }
    try {
      if (isNew) { const r = await post(`/admin/${entity}`, body); toast(t('Created')); nav(`/admin/${entity}/${r.item.id}`); }
      else { await put(`/admin/${entity}/${id}`, body); toast(t('Saved — previous version kept')); load(); }
    } catch (e: any) { setErr(e.message); }
  };
  const remove = async () => { if (!(await askConfirm({ title: t('Delete {0}?', id), message: t('A snapshot is kept in the version history.'), confirmLabel: t('Delete'), tone: 'danger' }))) return; await del(`/admin/${entity}/${id}`); toast(t('Deleted')); nav(`/admin/${entity}`); };
  const restore = async (vid: number) => { if (!(await askConfirm({ title: t('Restore this version?'), message: t('The current state is saved as a new version first.'), confirmLabel: t('Restore'), icon: 'history' }))) return; await post(`/admin/${entity}/${id}/versions/${vid}/restore`); toast(t('Version restored')); load(); };

  return (
    <div className="page">
      <PageHead eyebrow={`${meta.label}${!isNew && item.version ? ` · v${item.version}` : ''}`} title={isNew ? `New ${meta.label.toLowerCase().replace(/s$/, '')}` : item.title ?? item.name ?? item.id}
        actions={<><Link className="btn btn-ghost" to={`/admin/${entity}`}>{t('Back')}</Link>{!isNew && <button className="btn btn-danger" onClick={remove}><Icon name="trash" size={15} /> {t('Delete')}</button>}<button className="btn btn-primary" onClick={save}>{t('Save')}</button></>} />
      {err && <div className="alert error" style={{ marginBottom: 16 }} role="alert">{err}</div>}
      <div className="grid g-main">
        <div className="card stack-lg">
          {meta.fields.map((f) => {
            const fid = `f-${f.name}`;
            const label = <label htmlFor={fid}>{f.label ?? f.name.replace(/_/g, ' ')}{f.required && ' *'}</label>;
            if (f.name === 'id' && !isNew) return <div className="field" key={f.name}>{label}<input id={fid} className="input mono" value={item.id} disabled /></div>;
            if (f.type === 'boolean') return <label key={f.name} className="row" style={{ fontSize: 14, fontWeight: 600 }}><input id={fid} type="checkbox" checked={!!item[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> {f.label ?? f.name.replace(/_/g, ' ')}</label>;
            if (f.type === 'select' && f.ref) return <div className="field" key={f.name}>{label}<RefSelect id={fid} entity={f.ref} value={item[f.name]} onChange={(v) => set(f.name, v)} /></div>;
            if (f.type === 'select') return <div className="field" key={f.name}>{label}<select id={fid} className="select" value={item[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}><option value="">—</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select></div>;
            if (f.type === 'number') return <div className="field" key={f.name}>{label}<input id={fid} type="number" className="input" value={item[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} /></div>;
            if (f.type === 'json') return <div className="field" key={f.name}>{label}<textarea id={fid} className="textarea code" value={jsonText[f.name] ?? JSON.stringify(item[f.name] ?? (f.name === 'options' || f.name === 'answer' ? [] : {}), null, 2)} onChange={(e) => setJsonText({ ...jsonText, [f.name]: e.target.value })} spellCheck={false} /></div>;
            if (f.type === 'markdown') return (
              <div className="field" key={f.name}><div className="row between">{label}<button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(!preview)}>{preview ? t('Edit') : t('Preview')}</button></div>
                {preview ? <div className="card tight"><Markdown source={item[f.name] ?? ''} /></div> : <textarea id={fid} className="textarea code" style={{ minHeight: 420 }} value={item[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} spellCheck={false} />}
                <span className="hint">{tx('Markdown. Callouts: {0}, {1}, {2}, {3}.', <code>&gt; [!TIP]</code>, <code>[!NOTE]</code>, <code>[!WARNING]</code>, <code>[!EXAM]</code>)}</span></div>
            );
            if (f.type === 'textarea') return <div className="field" key={f.name}>{label}<textarea id={fid} className="textarea" value={item[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} /></div>;
            return <div className="field" key={f.name}>{label}<input id={fid} className="input" value={item[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} /></div>;
          })}
          {Object.entries(meta.relations).map(([rel, ref]) => (
            <div className="field" key={rel}><label htmlFor={`r-${rel}`}>{rel}</label><RefSelect id={`r-${rel}`} entity={ref} value={item[rel]} multiple onChange={(v) => set(rel, v)} /></div>
          ))}
        </div>
        <aside className="stack-lg">
          {!isNew && (
            <section className="card">
              <div className="card-head"><Eyebrow>{t('Version history')}</Eyebrow><span className="badge">{versions.length}</span></div>
              {versions.length ? <ul className="list-plain">{versions.map((v) => (
                <li key={v.id} className="row between"><div><strong className="num">v{v.version}</strong> <span className="muted" style={{ fontSize: 12 }}>{v.author ?? '—'} · {fmtDate(v.created_at, true)}</span>{v.snapshot?._deleted && <span className="badge error" style={{ marginLeft: 6 }}>{t('deleted')}</span>}</div><button className="btn btn-sm btn-secondary" onClick={() => restore(v.id)}>{t('Restore')}</button></li>
              ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('No previous version.')}</p>}
            </section>
          )}
          {entity === 'labs' && <section className="card"><Eyebrow>{t('Lab data format')}</Eyebrow><p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>{t('JSON with')} <code>context</code>, <code>objective</code>, <code>setup</code> (<code>template</code>, <code>files</code>, <code>init</code>{t(') and')} <code>steps[]</code> (<code>id</code>, <code>title</code>, <code>instructions</code>, <code>checks[]</code>, <code>hints[4]</code>{t('). Check types are documented in docs/02-architecture.md.')}</p></section>}
        </aside>
      </div>
    </div>
  );
}
