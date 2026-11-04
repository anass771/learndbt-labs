import { patch, fmtDate, timeAgo } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Loading, PageHead } from '../../components/ui';

export default function AdminUsers() {
  const { user } = useAuth();
  const { data, reload } = useApi<any>('/admin/users');
  if (!data) return <Loading />;
  const setRole = async (id: number, role: string) => { try { await patch(`/admin/users/${id}`, { role }); toast('Role updated'); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <div className="page">
      <PageHead eyebrow="Users management" title="Learners & administrators." />
      <div className="card flush">
        <table className="table">
          <thead><tr><th>User</th><th>Plan</th><th>Lessons</th><th>Labs</th><th>Avg. score</th><th>Last seen</th><th>Joined</th><th>Role</th></tr></thead>
          <tbody>{data.users.map((u: any) => (
            <tr key={u.id}>
              <td><strong>{u.name}</strong><div className="muted" style={{ fontSize: 12 }}>{u.email}</div></td>
              <td>{u.plan ?? <span className="subtle">—</span>}</td>
              <td className="num">{u.lessons_completed}</td><td className="num">{u.labs_completed}</td>
              <td className="num">{u.avg_score != null ? `${u.avg_score}%` : '—'}</td>
              <td className="muted">{timeAgo(u.last_seen_at)}</td><td className="muted">{fmtDate(u.created_at)}</td>
              <td><select className="select" style={{ height: 32, width: 120 }} value={u.role} disabled={u.id === user?.id} onChange={(e) => setRole(u.id, e.target.value)} aria-label={`Role of ${u.name}`}><option value="learner">Learner</option><option value="admin">Admin</option></select></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
