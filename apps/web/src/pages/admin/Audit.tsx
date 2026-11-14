import { useState } from 'react';
import { fmtDate } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { Empty, Loading, PageHead } from '../../components/ui';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
const LABELS: Record<string, string> = {
  'account.requested': t('Access requested'), 'account.approved': 'Approved', 'account.rejected': 'Rejected', 'account.suspended': 'Suspended',
  'account.reactivated': 'Reactivated', 'account.role_changed': t('Role changed'), 'account.plan_changed': t('Plan changed'), 'account.cohort_changed': t('Cohort changed'),
  'account.deleted': t('Account deleted'), 'account.deleted_by_user': t('Account deleted by its owner'), 'data.exported': t('Data exported'),
  'cohort.created': t('Cohort created'), 'cohort.deleted': t('Cohort deleted'), 'email.test': t('Test email'), 'workspace.opened': t('Environment opened'),
  'discussion.hide': t('Message hidden'), 'discussion.unhide': t('Message restored'), 'discussion.delete': t('Message deleted'), 'discussion.dismiss_reports': t('Reports dismissed'),
};

export default function AdminAudit() {
  const [filter, setFilter] = useState('');
  const { data } = useApi<any>(`/admin/audit?limit=200${filter ? `&action=${filter}` : ''}`);
  return (
    <div className="page">
      <PageHead eyebrow={t('Audit log')} title={t('Who did what, and when.')} lede={t('Approvals, rejections, suspensions, role and plan changes, data exports and deletions.')} />
      <div className="row" style={{ marginBottom: 14 }}>
        <select className="select" style={{ maxWidth: 260 }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t('Filter')}>
          <option value="">{t('All actions')}</option><option value="account">{t('Accounts')}</option><option value="cohort">{t('Cohorts')}</option><option value="data">{t('Data (GDPR)')}</option><option value="email">{t('Emails')}</option><option value="discussion">{t('Discussions')}</option>
        </select>
        {data && <span className="muted" style={{ fontSize: 13 }}>{tx('{0} entries in total', data.total)}</span>}
      </div>
      <div className="card flush">
        {!data ? <Loading /> : data.entries.length ? (
          <table className="table">
            <thead><tr><th>{t('Date')}</th><th>{t('Action')}</th><th>{t('Account concerned')}</th><th>{t('By')}</th><th>{t('Details')}</th></tr></thead>
            <tbody>{data.entries.map((e: any) => (
              <tr key={e.id}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDate(e.created_at, true)}</td>
                <td><span className="badge outline">{LABELS[e.action] ?? e.action}</span></td>
                <td>{e.target_email ?? '—'}</td>
                <td className="muted">{e.actor_email ?? t('system')}</td>
                <td className="muted" style={{ fontSize: 12.5, maxWidth: 360 }}>{Object.entries(e.details ?? {}).filter(([, v]) => v !== null && v !== false && v !== '').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title={t('Nothing recorded yet')} icon="history" />}
      </div>
    </div>
  );
}
