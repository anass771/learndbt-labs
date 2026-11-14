import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { fmtMinutes } from '../lib/api';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, levelLabel, LinkButton, Loading, Metric, PageHead, StatusBadge, StatusIcon } from '../components/ui';

import { t } from '../i18n';
export default function LabsPage() {
  useCrumbs([{ label: t('Labs') }]);
  const { data, error } = useApi<any>('/labs');
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const done = data.labs.filter((l: any) => l.status === 'completed').length;
  const started = data.labs.filter((l: any) => l.status === 'in_progress').length;
  return (
    <div className="page">
      <PageHead eyebrow={t('Hands-on labs')} title={t('Build real dbt skills.')} lede={t('Each lab runs in your own isolated workspace with a real terminal. Your work is saved automatically and validated against your actual files, DAG and data.')}
        actions={<LinkButton to="/app/workspace" variant="secondary" icon="code">{t('Open my workspace')}</LinkButton>} />
      <div className="grid g-3" style={{ marginBottom: 28 }}>
        <div className="card"><Metric value={<>{done}<small> / {data.labs.length}</small></>} label={t('Labs completed')} /></div>
        <div className="card"><Metric value={started} label={t('In progress')} /></div>
        <div className="card"><Metric value={fmtMinutes(data.labs.reduce((a: number, l: any) => a + (l.status === 'completed' ? 0 : l.minutes), 0))} label={t('Practice remaining')} /></div>
      </div>
      <div className="card flush">
        <table className="table">
          <thead><tr><th style={{ width: 40 }}></th><th>{t('Lab')}</th><th>{t('Module')}</th><th>{t('Difficulty')}</th><th>{t('Duration')}</th><th>{t('Status')}</th><th></th></tr></thead>
          <tbody>{data.labs.map((l: any) => (
            <tr key={l.id}>
              <td><StatusIcon status={l.status === 'not_started' ? 'available' : l.status} small /></td>
              <td><Link to={`/app/labs/${l.id}`} style={{ fontWeight: 600 }}>{l.title}</Link>{l.is_capstone ? <span className="badge accent" style={{ marginLeft: 8 }}>{t('Capstone')}</span> : null}</td>
              <td className="muted"><Link to={`/app/modules/${l.module_id}`} style={{ color: 'inherit' }}>{l.module_title}</Link></td>
              <td><span className="badge outline">{levelLabel(l.difficulty)}</span></td>
              <td className="muted num">{fmtMinutes(l.minutes)}</td>
              <td><StatusBadge status={l.status} /></td>
              <td style={{ textAlign: 'right' }}><Link className="btn btn-sm btn-secondary" to={`/app/labs/${l.id}`}>{l.status === 'completed' ? t('Review') : l.status === 'in_progress' ? t('Continue') : t('Start')} <Icon name="arrow" size={13} /></Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
