import { post, timeAgo } from '../../lib/api';
import { toast } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { ErrorBox, Eyebrow, Loading, Metric, PageHead } from '../../components/ui';
import { askConfirm } from '../../components/Dialogs';

const mb = (b?: number | null) => (b == null ? '—' : `${Math.round(b / 1024 / 1024)} MB`);

/** Supervision of learner environments (D13) and POC measurements (start time, RAM, CPU). */
export default function AdminWorkspaces() {
  const { data, error, reload } = useApi<any>('/admin/workspaces');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const running = data.workspaces.filter((w: any) => w.state === 'running');
  const totalMem = running.reduce((a: number, w: any) => a + (w.memory_bytes ?? 0), 0);
  const act = async (ws: string, action: string, label: string) => {
    if (action !== 'stop' && !(await askConfirm({ title: `${label}?`, message: 'Files are kept.' }))) return;
    try { await post(`/admin/workspaces/${ws}/${action}`); toast(`${label}: done`); reload(); } catch (e: any) { toast(e.message); }
  };
  return (
    <div className="page">
      <PageHead eyebrow="Supervision" title="Learner environments." lede={`One isolated VS Code container per learner (${data.driver} driver). Stopped automatically after ${data.idle_minutes} min of inactivity; files persist.`}
        actions={<button className="btn btn-secondary" onClick={reload}>Refresh</button>} />
      <div className="grid g-4" style={{ marginBottom: 24 }}>
        <div className="card"><Metric value={running.length} unit={`/ ${data.workspaces.length}`} label="Running / total environments" /></div>
        <div className="card"><Metric value={mb(totalMem)} label="RAM used by running environments" size="md" /></div>
        <div className="card"><Metric value={data.start.p50 != null ? `${data.start.p50.toFixed(1)} s` : '—'} label={`Median start time (${data.start.count} starts)`} size="md" /></div>
        <div className="card"><Metric value={data.start.max != null ? `${data.start.max.toFixed(1)} s` : '—'} label="Slowest start (target < 30 s)" size="md" /></div>
      </div>
      <div className="card flush">
        <table className="table">
          <thead><tr><th>Learner</th><th>State</th><th>RAM</th><th>CPU</th><th>Last activity</th><th>Image</th><th /></tr></thead>
          <tbody>{data.workspaces.map((w: any) => (
            <tr key={w.ws}>
              <td>{w.user ? <><strong>{w.user.name}</strong><div className="muted" style={{ fontSize: 12 }}>{w.user.email}</div></> : <span className="mono subtle">{w.ws}</span>}</td>
              <td><span className={`badge ${w.state === 'running' ? 'success' : ''}`}>{w.state}</span></td>
              <td className="num">{w.state === 'running' ? `${mb(w.memory_bytes)} / ${mb(w.memory_limit_bytes)}` : '—'}</td>
              <td className="num">{w.cpu_percent != null ? `${w.cpu_percent.toFixed(1)} %` : '—'}</td>
              <td className="muted">{timeAgo(w.last_active_at)}</td>
              <td>{w.outdated ? <span className="badge warning">update at next start</span> : <span className="badge outline">current</span>}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                {w.state === 'running' && <button className="btn btn-sm btn-ghost" onClick={() => act(w.ws, 'stop', 'Stop')}>Stop</button>}
                <button className="btn btn-sm btn-ghost" onClick={() => act(w.ws, 'restart', 'Restart from the latest image')}>Restart</button>
                <button className="btn btn-sm btn-ghost" onClick={() => act(w.ws, 'reset-settings', 'Reset VS Code settings')}>Reset settings</button>
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="hint" style={{ marginTop: 12 }}><Eyebrow>Note</Eyebrow> Restart and reset actions are recorded in the learner's activity feed.</p>
    </div>
  );
}
