import { patch, post, fmtDate, timeAgo } from '../../lib/api';
import { toast, useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { Loading, PageHead } from '../../components/ui';

export default function AdminUsers() {
  const { user } = useAuth();
  const { data, reload } = useApi<any>('/admin/users');
  if (!data) return <Loading />;
  const openWorkspace = async (id: number, name: string) => {
    // Open the tab synchronously (inside the click) so popup blockers allow it, then navigate it.
    const tab = window.open('about:blank', '_blank');
    try {
      const r = await post(`/admin/users/${id}/workspace`);
      if (tab) { tab.opener = null; tab.location.href = r.url; } else window.location.href = r.url;
      toast(`Opening ${name}'s environment (recorded in their activity)`);
    } catch (e: any) { tab?.close(); toast(e.message); }
  };
  const isAdmin = user?.role === 'admin';
  const setRole = async (id: number, role: string) => { try { await patch(`/admin/users/${id}`, { role }); toast('Role updated'); reload(); } catch (e: any) { toast(e.message); } };
  return (
    <div className="page">
      <PageHead eyebrow="Users management" title="Learners, trainers & administrators." lede="Trainers can open a learner's VS Code environment to help them; each access is visible in the learner's activity." />
      <div className="card flush">
        <table className="table">
          <thead><tr><th>User</th><th>Plan</th><th>Lessons</th><th>Labs</th><th>Avg. score</th><th>Last seen</th><th>Joined</th><th>Role</th><th /></tr></thead>
          <tbody>{data.users.map((u: any) => (
            <tr key={u.id}>
              <td><strong>{u.name}</strong><div className="muted" style={{ fontSize: 12 }}>{u.email}</div></td>
              <td>{u.plan ?? <span className="subtle">—</span>}</td>
              <td className="num">{u.lessons_completed}</td><td className="num">{u.labs_completed}</td>
              <td className="num">{u.avg_score != null ? `${u.avg_score}%` : '—'}</td>
              <td className="muted">{timeAgo(u.last_seen_at)}</td><td className="muted">{fmtDate(u.created_at)}</td>
              <td><select className="select" style={{ height: 32, width: 120 }} value={u.role} disabled={!isAdmin || u.id === user?.id} onChange={(e) => setRole(u.id, e.target.value)} aria-label={`Role of ${u.name}`}><option value="learner">Learner</option><option value="trainer">Trainer</option><option value="admin">Admin</option></select></td>
              <td style={{ textAlign: 'right' }}>{u.id !== user?.id && <button className="btn btn-sm btn-secondary" onClick={() => openWorkspace(u.id, u.name)}>Open environment</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
