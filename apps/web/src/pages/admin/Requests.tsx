import { useState } from 'react';
import { fmtDate, post } from '../../lib/api';
import { toast } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Modal } from '../../components/Modal';
import { Empty, Loading, PageHead } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
/** Access requests: review, then approve or reject (one or many at once). Emails are sent automatically. */
export default function AdminRequests() {
  const [tab, setTab] = useState<'pending' | 'rejected'>('pending');
  const { data, reload } = useApi<any>(`/admin/requests?status=${tab}`);
  const catalog = useApi<any>('/catalog');
  const cohorts = useApi<any>('/admin/cohorts');
  const [selected, setSelected] = useState<number[]>([]);
  const [dialog, setDialog] = useState<null | 'approve' | 'reject'>(null);
  const [plan, setPlan] = useState('');
  const [withSql, setWithSql] = useState(false);
  const [cohort, setCohort] = useState('');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading />;
  const rows = data.requests as any[];
  const toggle = (id: number) => setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  const open = (kind: 'approve' | 'reject', ids?: number[]) => { if (ids) setSelected(ids); setDialog(kind); };
  const run = async () => {
    setBusy(true);
    try {
      if (dialog === 'approve') {
        const r = await post('/admin/requests/approve', { user_ids: selected, plan_id: plan || null, sql: withSql, cohort_id: cohort ? Number(cohort) : null, message: message || undefined });
        toast(t('{0} account(s) approved — welcome email sent', r.approved));
      } else {
        const r = await post('/admin/requests/reject', { user_ids: selected, reason: reason || undefined, notify });
        toast(t('{0} request(s) rejected', r.rejected));
      }
      setDialog(null); setSelected([]); setMessage(''); setReason(''); reload();
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  const names = rows.filter((r) => selected.includes(r.id)).map((r) => r.name).join(', ');
  return (
    <div className="page">
      <PageHead eyebrow={t('Access requests')} title={t('Who wants to join?')} lede={t('New accounts wait for your approval. Approving sends a welcome email from noreply@learndbtlabs.com in the learner\'s language.')} />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'on' : ''} onClick={() => { setTab('pending'); setSelected([]); }}>{t('Pending')}</button>
        <button role="tab" aria-selected={tab === 'rejected'} className={tab === 'rejected' ? 'on' : ''} onClick={() => { setTab('rejected'); setSelected([]); }}>{t('Rejected')}</button>
      </div>
      {selected.length > 0 && (
        <div className="card tight row" style={{ marginBottom: 14, position: 'sticky', top: 'calc(var(--topbar-h) + 8px)', zIndex: 5 }}>
          <strong>{tx('{0} selected', selected.length)}</strong><div className="grow" />
          <button className="btn btn-primary btn-sm" onClick={() => open('approve')}>{t('Approve')}</button>
          {tab === 'pending' && <button className="btn btn-danger btn-sm" onClick={() => open('reject')}>{t('Reject')}</button>}
          <button className="btn btn-ghost btn-sm" onClick={() => setSelected([])}>{t('Clear')}</button>
        </div>
      )}
      <div className="card flush">
        {rows.length ? (
          <table className="table">
            <thead><tr>
              <th style={{ width: 36 }}><input type="checkbox" aria-label={t('Select all')} checked={selected.length === rows.length} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} /></th>
              <th>{t('Applicant')}</th><th>{t('Company · role')}</th><th>{t('Motivation')}</th><th>Lang.</th><th>{tab === 'pending' ? t('Requested') : t('Rejected')}</th><th />
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><input type="checkbox" aria-label={t('Select {0}', r.name)} checked={selected.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                <td><strong>{r.name}</strong><div className="muted" style={{ fontSize: 12 }}>{r.email}</div></td>
                <td>{r.company ?? '—'}<div className="muted" style={{ fontSize: 12 }}>{r.job_title ?? ''}</div></td>
                <td style={{ maxWidth: 320, fontSize: 13 }} className="muted">{r.motivation ?? <span className="subtle">—</span>}{tab === 'rejected' && r.status_reason && <div style={{ color: 'var(--error)' }}>{tx('Reason: {0}', r.status_reason)}</div>}</td>
                <td><span className="badge outline">{r.locale?.toUpperCase()}</span></td>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDate(tab === 'pending' ? r.created_at : r.status_changed_at, true)}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button className="btn btn-primary btn-sm" onClick={() => open('approve', [r.id])}>{t('Approve')}</button>{' '}
                  {tab === 'pending' && <button className="btn btn-ghost btn-sm" onClick={() => open('reject', [r.id])}>{t('Reject')}</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title={tab === 'pending' ? t('No pending request') : t('No rejected request')} icon="flag">{tab === 'pending' ? t('New sign-ups will appear here. You are also notified at contact@learndbtlabs.com.') : ''}</Empty>}
      </div>

      {dialog === 'approve' && (
        <Modal title={`Approve ${selected.length > 1 ? `${selected.length} accounts` : names}`} onClose={() => setDialog(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>{t('Cancel')}</button><button className="btn btn-primary" disabled={busy} onClick={run}>{busy ? t('Approving…') : t('Approve and send the welcome email')}</button></>}>
          <div className="field"><label htmlFor="ap-plan">{t('Training plan')}</label>
            <select id="ap-plan" className="select" value={plan} onChange={(e) => setPlan(e.target.value)}>
              <option value="">{t('Let the learner choose')}</option>
              {(catalog.data?.plans ?? []).filter((p: any) => !p.is_custom).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <label className="row" style={{ fontSize: 14 }}><input type="checkbox" checked={withSql} disabled={!plan} onChange={(e) => setWithSql(e.target.checked)} /> {t('Include the SQL Bootcamp (38 modules before the dbt chapters)')}</label>
          <div className="field"><label htmlFor="ap-cohort">{t('Cohort')}</label>
            <select id="ap-cohort" className="select" value={cohort} onChange={(e) => setCohort(e.target.value)}>
              <option value="">{t('No cohort')}</option>
              {(cohorts.data?.cohorts ?? []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div className="field"><label htmlFor="ap-msg">{tx('Personal message {0}', <span className="subtle">{t('(optional, added to the email)')}</span>)}</label>
            <textarea id="ap-msg" className="textarea" style={{ minHeight: 80 }} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('Bienvenue dans la promo de janvier !')} /></div>
        </Modal>
      )}
      {dialog === 'reject' && (
        <Modal title={`Reject ${selected.length > 1 ? `${selected.length} requests` : names}`} onClose={() => setDialog(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setDialog(null)}>{t('Cancel')}</button><button className="btn btn-danger" disabled={busy} onClick={run}>{busy ? t('Rejecting…') : t('Reject')}</button></>}>
          <div className="field"><label htmlFor="rj-reason">{tx('Reason {0}', <span className="subtle">{t('(optional, shown to the applicant)')}</span>)}</label>
            <textarea id="rj-reason" className="textarea" style={{ minHeight: 80 }} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <label className="row" style={{ fontSize: 14 }}><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> {t('Send a courteous email to the applicant')}</label>
        </Modal>
      )}
    </div>
  );
}
