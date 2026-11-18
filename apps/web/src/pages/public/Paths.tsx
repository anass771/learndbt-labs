import { Link } from 'react-router-dom';
import { useApi } from '../../lib/hooks';
import { fmtMinutes } from '../../lib/api';
import { Eyebrow, Icon, Loading, pad2 } from '../../components/ui';
import { PublicLayout } from './PublicLayout';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
export default function PathsPage() {
  const { data } = useApi<any>('/catalog');
  if (!data) return <PublicLayout><Loading /></PublicLayout>;
  return (
    <PublicLayout>
      <section className="public-section">
        <Eyebrow tone="primary">{t('Learning paths')}</Eyebrow>
        <h1 className="title-xl" style={{ margin: '8px 0 12px' }}>{t('Choose the plan that fits your goal.')}</h1>
        <p className="lede">{t('Every plan uses the same curriculum, labs and assessments — they differ by scope and pace. You can change plan at any time without losing progress.')}</p>
        <p className="muted" style={{ marginTop: 24, marginBottom: 0 }}>{t('Every plan is dbt only. When you start, you can add the SQL Bootcamp (optional, +{0} modules) before the dbt chapters.', data.tracks?.['sql-bootcamp']?.length ?? 38)}</p>
        <div className="grid g-3" style={{ marginTop: 32 }}>
          {data.plans.map((p: any) => (
            <div className="card stack" key={p.id}>
              <div className="row between"><Eyebrow>{tx('{0} pace', p.pace)}</Eyebrow>{p.certification && <span className="badge accent">{t('Certification')}</span>}</div>
              <h3 className="title-md">{p.name}</h3>
              <p className="muted" style={{ margin: 0 }}>{p.description}</p>
              <div className="row muted" style={{ fontSize: 13 }}><Icon name="clock" size={15} />{tx(' ~{0} h / week · {1}', p.weekly_hours, p.is_custom ? t('you pick the modules') : t('{0} modules', p.module_ids.length))}</div>
            </div>
          ))}
        </div>
      </section>
      <section className="public-section">
        <h2 className="title-lg" style={{ marginBottom: 8 }}>{t('The full curriculum')}</h2>
        {data.phases.map((ph: any) => (
          <div className="phase" key={ph.phase}>
            <div>
              <div className="phase-num">{tx('PART {0}', ph.code)}</div>
              <div className="phase-name">{ph.title}</div>
              <p className="muted" style={{ fontSize: 14 }}>{ph.description}</p>
            </div>
            <div>
              {data.modules.filter((m: any) => m.phase === ph.phase).map((m: any) => (
                <div key={m.id} className="module-row" style={{ gridTemplateColumns: '40px minmax(0,1fr) 120px' }}>
                  <span className="m-num">{pad2(m.ord)}</span>
                  <div><div className="m-title">{m.title}</div><div className="muted" style={{ fontSize: 13 }}>{m.summary}</div></div>
                  <span className="muted num" style={{ fontSize: 13, textAlign: 'right' }}>{fmtMinutes(m.minutes)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="row" style={{ justifyContent: 'center', marginTop: 32 }}><Link to="/register" className="btn btn-primary btn-lg">{t('Create my account')}</Link></div>
      </section>
    </PublicLayout>
  );
}
