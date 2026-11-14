import { useState } from 'react';
import { Link } from 'react-router-dom';
import { del, fmtDate, patch, post } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Modal } from '../../components/Modal';
import { Empty, Eyebrow, Loading, Metric, PageHead, Progress } from '../../components/ui';
import { askConfirm } from '../../components/Dialogs';

import { t } from '../../i18n';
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
      toast(t('Cohort saved')); setEdit(null); reload();
    } catch (e: any) { toast(e.message); }
  };
  const remove = async (c: any) => { if (!(await askConfirm({ title: t('Delete the cohort "{0}"?', c.name), message: t('Its learners are kept, without cohort.'), confirmLabel: t('Delete'), tone: 'danger' }))) return; await del(`/admin/cohorts/${c.id}`); reload(); };
  return (
    <div className="page">
      <PageHead eyebrow={t('Cohorts')} title={t('Groups of learners.')} lede={t('Assign learners to a cohort when approving them, then follow each group\'s progress.')}
        actions={isAdmin && <button className="btn btn-primary" onClick={() => setEdit({ name: '', description: '', start_date: '', end_date: '' })}>{t('New cohort')}</button>} />
      {data.cohorts.length ? (
        <div className="grid g-3">
          {data.cohorts.map((c: any) => (
            <div className="card stack" key={c.id}>
              <div className="row between"><Eyebrow>{c.start_date ? `${fmtDate(c.start_date)}${c.end_date ? ` → ${fmtDate(c.end_date)}` : ''}` : t('No dates')}</Eyebrow>
                {isAdmin && <span className="row" style={{ gap: 2 }}><button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...c })}>{t('Edit')}</button><button className="btn btn-ghost btn-sm" onClick={() => remove(c)}>{t('Delete')}</button></span>}</div>
              <h3 className="title-md">{c.name}</h3>
              {c.description && <p className="muted" style={{ margin: 0, fontSize: 14 }}>{c.description}</p>}
              <div className="grid g-2" style={{ gap: 10 }}>
                <Metric value={c.members} label={t('Active learners')} size="md" />
                <Metric value={c.active_7d} label={t('Active this week')} size="md" />
              </div>
              <div><div className="row between" style={{ fontSize: 13 }}><span className="muted">{t('Average progress')}</span><strong className="num">{c.avg_progress ?? '—'}{c.avg_progress != null && '%'}</strong></div><Progress value={c.avg_progress ?? 0} size="thin" /></div>
              <div><div className="row between" style={{ fontSize: 13 }}><span className="muted">{t('Average readiness')}</span><strong className="num">{c.avg_readiness ?? '—'}{c.avg_readiness != null && '%'}</strong></div><Progress value={c.avg_readiness ?? 0} size="thin" tone="success" /></div>
              <Link className="btn btn-secondary btn-sm" to={`/admin/learners?cohort=${c.id}`}>{t('See learners')}</Link>
            </div>
          ))}
        </div>
      ) : <div className="card"><Empty title={t('No cohort yet')} icon="path">{t('Create a cohort, e.g. “Promo janvier 2027”, then choose it when approving requests.')}</Empty></div>}
      {edit && (
        <Modal title={edit.id ? t('Edit cohort') : t('New cohort')} onClose={() => setEdit(null)} footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>{t('Cancel')}</button><button className="btn btn-primary" disabled={!edit.name?.trim()} onClick={save}>{t('Save')}</button></>}>
          <div className="field"><label htmlFor="c-name">{t('Name')}</label><input id="c-name" className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder={t('Promo janvier 2027')} /></div>
          <div className="field"><label htmlFor="c-desc">{t('Description')}</label><textarea id="c-desc" className="textarea" style={{ minHeight: 64 }} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
          <div className="grid g-2" style={{ gap: 12 }}>
            <div className="field"><label htmlFor="c-start">{t('Start date')}</label><input id="c-start" type="date" className="input" value={edit.start_date ?? ''} onChange={(e) => setEdit({ ...edit, start_date: e.target.value })} /></div>
            <div className="field"><label htmlFor="c-end">{t('End date')}</label><input id="c-end" type="date" className="input" value={edit.end_date ?? ''} onChange={(e) => setEdit({ ...edit, end_date: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
