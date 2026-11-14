import { Link } from 'react-router-dom';
import { useApi } from '../../lib/hooks';
import { Eyebrow, Icon, StatusIcon } from '../../components/ui';
import { PublicLayout } from './PublicLayout';

import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
function LabPreview() {
  return (
    <div className="ws-theme" style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)', background: 'var(--ws-bg)', color: 'var(--ws-text)', fontFamily: 'var(--font-mono)', fontSize: 12.5 }} aria-hidden="true">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid var(--ws-border)', background: 'var(--ws-panel)', fontFamily: 'var(--font-sans)', fontSize: 12 }}>
        {tx('{0} Session active{1}', <span style={{ color: 'var(--ws-ok)' }}>●</span>, <span style={{ marginLeft: 'auto', color: 'var(--ws-muted)' }}>{t('✓ All changes saved')}</span>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr' }}>
        <div style={{ padding: 12, borderRight: '1px solid var(--ws-border)', background: 'var(--ws-panel)', color: 'var(--ws-muted)', lineHeight: 1.9, fontSize: 12 }}>
          <div>{t('▾ models')}</div><div style={{ paddingLeft: 12 }}>{t('▾ staging')}</div>
          <div style={{ paddingLeft: 24, color: 'var(--ws-text)', background: 'var(--ws-active)', borderRadius: 4 }}>stg_orders.sql</div>
          <div style={{ paddingLeft: 24 }}>_sources.yml</div><div style={{ paddingLeft: 12 }}>{t('▸ marts')}</div><div>dbt_project.yml</div>
        </div>
        <pre style={{ margin: 0, padding: '14px 16px', lineHeight: 1.7 }}>
<span style={{ color: '#a99cff' }}>{t('select')}</span>{'\n'}    id <span style={{ color: '#a99cff' }}>{t('as')}</span> order_id,{'\n'}    customer_id,{'\n'}    order_date,{'\n'}    status{'\n'}<span style={{ color: '#a99cff' }}>{t('from')}</span> <span style={{ color: '#f9a8d4' }}>{t('{{ source(\'raw\', \'orders\') }}')}</span>
        </pre>
      </div>
      <div style={{ borderTop: '1px solid var(--ws-border)', padding: '12px 16px', lineHeight: 1.75, background: '#080a17' }}>
        <div>{tx('{0}:{1}$ dbt build -s +fct_orders', <span style={{ color: '#7583ff' }}>{t('learner')}</span>, <span style={{ color: '#9be7b5' }}>{t('lab-staging-models')}</span>)}</div>
        <div style={{ color: 'var(--ws-muted)' }}>{t('Running 3 models, 4 data tests…')}</div>
        <div style={{ color: 'var(--ws-ok)' }}>{t('✓ Completed successfully — PASS=7 WARN=0 ERROR=0')}</div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { data } = useApi<any>('/catalog');
  const c = data?.counts;
  return (
    <PublicLayout>
      <section className="hero">
        <div className="stack-lg">
          <Eyebrow tone="primary" dot>{t('dbt Analytics Engineer — learning platform')}</Eyebrow>
          <h1>{tx('Build real dbt skills.{0}{1}', <br />, <em>{t('Ready for certification.')}</em>)}</h1>
          <p className="lede">{t('A structured trajectory from SQL and Git to production-grade dbt — with a personal VS Code workspace, a real terminal, auto-validated labs and an exam-readiness score.')}</p>
          <div className="row wrap">
            <Link to="/register" className="btn btn-primary btn-lg">{t('Start your path')} <Icon name="arrow" size={16} /></Link>
            <Link to="/paths" className="btn btn-secondary btn-lg">{t('Explore the curriculum')}</Link>
          </div>
          <div className="row wrap muted" style={{ fontSize: 13, gap: 20 }}>
            <span className="row" style={{ gap: 6 }}><Icon name="terminal" size={16} /> {t('Real Unix shell & dbt')}</span>
            <span className="row" style={{ gap: 6 }}><Icon name="history" size={16} /> {t('Autosave & version history')}</span>
            <span className="row" style={{ gap: 6 }}><Icon name="target" size={16} /> {t('Exam-aligned objectives')}</span>
          </div>
        </div>
        <LabPreview />
      </section>

      <div className="stat-band" style={{ maxWidth: 'var(--content-max)', margin: '0 auto' }}>
        {[[c?.modules, t('Chapters'), t('of the dbt-bible, in 10 parts')], [c?.labs, t('Hands-on labs'), t('validated automatically')], [c?.questions, t('Questions'), t('quizzes & 3 full mock exams')], [7, t('Exam topics'), t('mapped objective by objective')]].map(([v, l, s]) => (
          <div key={l as string}><div className="metric md">{v ?? '—'}</div><div style={{ fontWeight: 650, marginTop: 6 }}>{l}</div><div className="muted" style={{ fontSize: 13 }}>{s}</div></div>
        ))}
      </div>

      <section className="public-section">
        <div className="section-title"><div className="stack" style={{ gap: 6 }}><Eyebrow>{t('Your trajectory')}</Eyebrow><h2 className="title-lg">{t('From starting point to certification-ready.')}</h2></div></div>
        <div className="phase-rail">
          {(data?.phases ?? []).map((p: any, i: number) => (
            <div key={p.phase} className={`phase-cell ${i === 0 ? 'in_progress' : ''}`}>
              <div className="p-code">{tx('PART {0}', p.code)}</div>
              <div className="p-title">{p.title.toUpperCase()}</div>
              <div className="muted" style={{ fontSize: 13 }}>{p.description}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>{tx('{0} chapter(s)', (data?.modules ?? []).filter((m: any) => m.phase === p.phase).length)}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="public-section">
        <div className="grid g-3">
          {[
            ['code', t('An integrated workspace'), t('Explorer, SQL/YAML editor with autocompletion, a real terminal running dbt and Git — isolated per learner.')],
            ['check', t('Labs that check your work'), t('Files, compiled SQL, the DAG, data in DuckDB, tests and Git history are verified. Hints come progressively, never the answer first.')],
            ['cert', t('Certification Center'), t('Readiness score, progress per exam domain, timed mock exams, and an Error Notebook that turns mistakes into revision.')],
          ].map(([icon, t, d]) => (
            <div className="card" key={t}>
              <span className="status-icon in_progress" style={{ width: 36, height: 36, borderRadius: 10 }}><Icon name={icon} size={18} /></span>
              <h3 className="title-md" style={{ margin: '16px 0 8px' }}>{t}</h3>
              <p className="muted" style={{ margin: 0 }}>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="public-section">
        <div className="card ink" style={{ padding: 40 }}>
          <div className="grid g-2" style={{ alignItems: 'center' }}>
            <div className="stack">
              <Eyebrow>{t('Certification readiness')}</Eyebrow>
              <h2 className="title-lg">{t('Know exactly where you stand.')}</h2>
              <p className="muted" style={{ margin: 0 }}>{t('Your score combines training progress, quiz and lab results, mock exams and regularity — and tells you what to revise next.')}</p>
            </div>
            <div className="stack" style={{ gap: 8 }}>
              {[t('Fundamentals'), t('Models & sources'), 'Materializations', t('Testing'), 'CI/CD', t('Mock exam')].map((s, i) => (
                <div key={s} className="row" style={{ gap: 10 }}><StatusIcon status={i < 3 ? 'completed' : i === 3 ? 'in_progress' : 'available'} small /><span style={{ fontSize: 14 }}>{s}</span></div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
