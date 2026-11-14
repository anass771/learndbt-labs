import { useState } from 'react';
import { Link } from 'react-router-dom';
import { del, fmtDate, patch, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Modal } from '../../components/Modal';
import { Empty, Eyebrow, Loading, Metric, PageHead, Progress } from '../../components/ui';
import { askConfirm } from '../../components/Dialogs';

export default function AdminCohorts() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { data, reload } = useApi<any>('/admin/cohorts');
  const [edit, setEdit] = useState<any | null>(null);
  if (!data) return <Loading />;
  const save = async () => {
    try {
      const body = { name: edit.name, description: edit.description, start_date: edit.start_date || null, end_date: edit.end_date || null };
      if (edit.id) await patch(`/admin/cohorts/${edit.id}`, body); else await post('/admin/cohorts', body);
      toast('Cohort saved'); setEdit(null); reload();
    } catch (e: any) { toast(e.message); }
  };
  const remove = async (c: any) => { if (!(await askConfirm({ title: `Delete the cohort "${c.name}"?`, message: 'Its learners are kept, without cohort.', confirmLabel: 'Delete', tone: 'danger' }))) return; await del(`/admin/cohorts/${c.id}`); reload(); };
  return (
    <div className="page">
      <PageHead eyebrow="Cohorts" title="Groups of learners." lede="Assign learners to a cohort when approving them, then follow each group's progress."
        actions={isAdmin && <button className="btn btn-primary" onClick={() => setEdit({ name: '', description: '', start_date: '', end_date: '' })}>New cohort</button>} />
      {data.cohorts.length ? (
        <div className="grid g-3">
          {data.cohorts.map((c: any) => (
            <div className="card stack" key={c.id}>
              <div className="row between"><Eyebrow>{c.start_date ? `${fmtDate(c.start_date)}${c.end_date ? ` → ${fmtDate(c.end_date)}` : ''}` : 'No dates'}</Eyebrow>
                {isAdmin && <span className="row" style={{ gap: 2 }}><button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...c })}>Edit</button><button className="btn btn-ghost btn-sm" onClick={() => remove(c)}>Delete</button></span>}</div>
              <h3 className="title-md">{c.name}</h3>
              {c.description && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{c.description}</p>}
              <div className="grid g-2" style={{ gap: 10 }}>
                <Metric value={c.members} label="Active learners" size="md" />
                <Metric value={c.active_7d} label="Active this week" size="md" />
              </div>
              <div><div className="row between" style={{ fontSize: 13 }}><span className="muted">Average progress</span><strong className="num">{c.avg_progress ?? '—'}{c.avg_progress != null && '%'}</strong></div><Progress value={c.avg_progress ?? 0} size="thin" /></div>
              <div><div className="row between" style={{ fontSize: 13 }}><span className="muted">Average readiness</span><strong className="num">{c.avg_readiness ?? '—'}{c.avg_readiness != null && '%'}</strong></div><Progress value={c.avg_readiness ?? 0} size="thin" tone="success" /></div>
              <Link className="btn btn-secondary btn-sm" to={`/admin/learners?cohort=${c.id}`}>See learners</Link>
            </div>
          ))}
        </div>
      ) : <div className="card"><Empty title="No cohort yet" icon="path">Create a cohort, e.g. “Promo janvier 2027”, then choose it when approving requests.</Empty></div>}
      {edit && (
        <Modal title={edit.id ? 'Edit cohort' : 'New cohort'} onClose={() => setEdit(null)} footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" disabled={!edit.name?.trim()} onClick={save}>Save</button></>}>
          <div className="field"><label htmlFor="c-name">Name</label><input id="c-name" className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Promo janvier 2027" /></div>
          <div className="field"><label htmlFor="c-desc">Description</label><textarea id="c-desc" className="textarea" style={{ minHeight: 64 }} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          <div className="grid g-2" style={{ gap: 12 }}>
            <div className="field"><label htmlFor="c-start">Start date</label><input id="c-start" type="date" className="input" value={edit.start_date ?? ''} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-end">End date</label><input id="c-end" type="date" className="input" value={edit.end_date ?? ''} onChange={(e) => setEdit({ ...edit, end_date: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
