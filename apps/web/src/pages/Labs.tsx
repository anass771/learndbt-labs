import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtMinutes } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, levelLabel, LinkButton, Loading, Metric, PageHead, StatusBadge, StatusIcon } from '../components/ui';

export default function LabsPage() {
  useCrumbs([{ label: 'Labs' }]);
  const { data, error } = useApi<any>('/labs');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const done = data.labs.filter((l: any) => l.status === 'completed').length;
  const started = data.labs.filter((l: any) => l.status === 'in_progress').length;
  return (
    <div className="page">
      <PageHead eyebrow="Hands-on labs" title="Build real dbt skills." lede="Each lab runs in your own isolated workspace with a real terminal. Your work is saved automatically and validated against your actual files, DAG and data."
        actions={<LinkButton to="/app/workspace" variant="secondary" icon="code">Open my workspace</LinkButton>} />
      <div className="grid g-3" style={{ marginBottom: 28 }}>
        <div className="card"><Metric value={<>{done}<small> / {data.labs.length}</small></>} label="Labs completed" /></div>
        <div className="card"><Metric value={started} label="In progress" /></div>
        <div className="card"><Metric value={fmtMinutes(data.labs.reduce((a: number, l: any) => a + (l.status === 'completed' ? 0 : l.minutes), 0))} label="Practice remaining" /></div>
      </div>
      <div className="card flush">
        <table className="table">
          <thead><tr><th style={{ width: 40 }}></th><th>Lab</th><th>Module</th><th>Difficulty</th><th>Duration</th><th>Status</th><th></th></tr></thead>
          <tbody>{data.labs.map((l: any) => (
            <tr key={l.id}>
              <td><StatusIcon status={l.status === 'not_started' ? 'available' : l.status} small /></td>
              <td><Link to={`/app/labs/${l.id}`} style={{ fontWeight: 600 }}>{l.title}</Link>{l.is_capstone ? <span className="badge accent" style={{ marginLeft: 8 }}>Capstone</span> : null}</td>
              <td className="muted"><Link to={`/app/modules/${l.module_id}`} style={{ color: 'inherit' }}>{l.module_title}</Link></td>
              <td><span className="badge outline">{levelLabel(l.difficulty)}</span></td>
              <td className="muted num">{fmtMinutes(l.minutes)}</td>
              <td><StatusBadge status={l.status} /></td>
              <td style={{ textAlign: 'right' }}><Link className="btn btn-sm btn-secondary" to={`/app/labs/${l.id}`}>{l.status === 'completed' ? 'Review' : l.status === 'in_progress' ? 'Continue' : 'Start'} <Icon name="arrow" size={13} /></Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
