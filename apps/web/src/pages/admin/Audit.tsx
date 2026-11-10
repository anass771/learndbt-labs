import { useState } from 'react';
import { fmtDate } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { Empty, Loading, PageHead } from '../../components/ui';

const LABELS: Record<string, string> = {
  'account.requested': 'Access requested', 'account.approved': 'Approved', 'account.rejected': 'Rejected', 'account.suspended': 'Suspended',
  'account.reactivated': 'Reactivated', 'account.role_changed': 'Role changed', 'account.plan_changed': 'Plan changed', 'account.cohort_changed': 'Cohort changed',
  'account.deleted': 'Account deleted', 'account.deleted_by_user': 'Account deleted by its owner', 'data.exported': 'Data exported',
  'cohort.created': 'Cohort created', 'cohort.deleted': 'Cohort deleted', 'email.test': 'Test email', 'workspace.opened': 'Environment opened',
  'discussion.hide': 'Message hidden', 'discussion.unhide': 'Message restored', 'discussion.delete': 'Message deleted', 'discussion.dismiss_reports': 'Reports dismissed',
};

export default function AdminAudit() {
  const [filter, setFilter] = useState('');
  const { data } = useApi<any>(`/admin/audit?limit=200${filter ? `&action=${filter}` : ''}`);
  return (
    <div className="page">
      <PageHead eyebrow="Audit log" title="Who did what, and when." lede="Approvals, rejections, suspensions, role and plan changes, data exports and deletions." />
      <div className="row" style={{ marginBottom: 14 }}>
        <select className="select" style={{ maxWidth: 260 }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter">
          <option value="">All actions</option><option value="account">Accounts</option><option value="cohort">Cohorts</option><option value="data">Data (GDPR)</option><option value="email">Emails</option><option value="discussion">Discussions</option>
        </select>
        {data && <span className="muted" style={{ fontSize: 13 }}>{data.total} entries in total</span>}
      </div>
      <div className="card flush">
        {!data ? <Loading /> : data.entries.length ? (
          <table className="table">
            <thead><tr><th>Date</th><th>Action</th><th>Account concerned</th><th>By</th><th>Details</th></tr></thead>
            <tbody>{data.entries.map((e: any) => (
              <tr key={e.id}>
                <td className="muted" style={{ whiteSpace: 'nowrap' }}>{fmtDate(e.created_at, true)}</td>
                <td><span className="badge outline">{LABELS[e.action] ?? e.action}</span></td>
                <td>{e.target_email ?? '—'}</td>
                <td className="muted">{e.actor_email ?? 'system'}</td>
                <td className="muted" style={{ fontSize: 12.5, maxWidth: 360 }}>{Object.entries(e.details ?? {}).filter(([, v]) => v !== null && v !== false && v !== '').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <Empty title="Nothing recorded yet" icon="history" />}
      </div>
    </div>
  );
}
