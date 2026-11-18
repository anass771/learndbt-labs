import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { post, fmtMinutes } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/hooks';
import { BrandMark, Eyebrow, Icon, Loading, Metric, pad2, StatusIcon } from '../components/ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
const LEVELS = [
  { id: 'beginner', label: t('New to data'), desc: t('Little or no SQL. Start from the foundations.') },
  { id: 'intermediate', label: t('Comfortable with SQL'), desc: 'You write queries daily; dbt is new.' },
  { id: 'advanced', label: t('Already using dbt'), desc: t('You want depth, governance and certification.') },
];
const KNOWN = [['sql', 'SQL'], ['git', 'Git'], ['unix', t('Command line')], ['yaml', 'YAML'], ['python', 'Python'], ['dbt-fundamentals', t('dbt basics')], ['testing', t('Data testing')], ['cicd', 'CI/CD']];

export default function Onboarding() {
  const { data } = useApi<any>('/catalog');
  const { user, refresh } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState('intermediate');
  const [known, setKnown] = useState<string[]>(['sql']);
  const [goal, setGoal] = useState(t('Pass the dbt Analytics Engineer certification'));
  const [planId, setPlanId] = useState('analytics-engineer');
  const [custom, setCustom] = useState<string[]>([]);
  const [sql, setSql] = useState(false);
  const current = useApi<any>('/me/plan');
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !current.data?.session) return;
    prefilled.current = true;
    setSql(!!current.data.session.with_sql);
  }, [current.data]);
  const [hours, setHours] = useState<number | ''>('');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const plan = data?.plans.find((p: any) => p.id === planId);
  const sqlIds: string[] = data?.tracks?.['sql-bootcamp'] ?? [];
  const baseIds: string[] = plan?.is_custom ? custom : plan?.module_ids ?? [];
  const withSql = !plan?.is_custom && sql;
  const moduleIds: string[] = withSql ? [...baseIds, ...sqlIds] : baseIds;
  const modules = (data?.modules ?? []).filter((m: any) => moduleIds.includes(m.id));
  const minutes = modules.reduce((a: number, m: any) => a + m.minutes, 0);
  const weekly = Number(hours || plan?.weekly_hours || 5);
  const weeks = Math.max(1, Math.ceil(minutes / 60 / weekly));
  const finish = useMemo(() => new Date(Date.now() + weeks * 7 * 86400_000), [weeks]);

  if (!data) return <Loading />;
  const submit = async () => {
    setBusy(true); setError('');
    try {
      await post('/me/session', { plan_id: planId, module_ids: custom, level, known_skills: known, goal, weekly_hours: weekly, target_date: target || null, sql: withSql });
      await refresh();
      nav('/app');
    } catch (e: any) { setError(e.message); setBusy(false); }
  };

  const steps = [t('Starting point'), t('Training plan'), t('Pace & goal')];
  return (
    <div style={{ minHeight: '100vh' }}>
      <header className="public-nav"><span className="brand" style={{ padding: 0 }}><BrandMark /> {t('LearnDBT Labs')}</span><div className="grow" />
        <ol className="row" style={{ listStyle: 'none', margin: 0, padding: 0, gap: 18 }} aria-label={t('Onboarding steps')}>
          {steps.map((s, i) => <li key={s} className="row" style={{ gap: 8, fontSize: 13, fontWeight: 600, color: i === step ? 'var(--brand-primary)' : 'var(--text-muted)' }}><StatusIcon status={i < step ? 'completed' : i === step ? 'current' : 'available'} small />{s}</li>)}
        </ol>
      </header>
      <div className="page" style={{ maxWidth: 1040 }}>
        <div className="grid g-main" style={{ alignItems: 'start' }}>
          <div className="stack-lg">
            {step === 0 && (
              <>
                <div className="stack" style={{ gap: 6 }}><Eyebrow tone="primary">{tx('Welcome, {0}', user?.name)}</Eyebrow><h1 className="title-xl">{t('Where are you starting from?')}</h1><p className="lede" style={{ margin: 0 }}>{t('This sets your starting point. You can change it later.')}</p></div>
                <div className="stack">
                  {LEVELS.map((l) => (
                    <button key={l.id} type="button" className={`card tight plan-card ${level === l.id ? 'selected' : ''}`} onClick={() => setLevel(l.id)} aria-pressed={level === l.id}>
                      <strong>{l.label}</strong><span className="muted" style={{ fontSize: 14 }}>{l.desc}</span>
                    </button>
                  ))}
                </div>
                <div className="stack"><span className="label">{t('Skills you already have')}</span>
                  <div className="row wrap" style={{ gap: 8 }}>{KNOWN.map(([id, label]) => (
                    <button key={id} type="button" className={`chip ${known.includes(id) ? 'on' : ''}`} aria-pressed={known.includes(id)} onClick={() => setKnown(known.includes(id) ? known.filter((k) => k !== id) : [...known, id])}>{known.includes(id) && <Icon name="check" size={14} />}{label}</button>
                  ))}</div>
                </div>
                <div className="field"><label htmlFor="goal">{t('Your final objective')}</label><input id="goal" className="input" value={goal} onChange={(e) => setGoal(e.target.value)} /></div>
              </>
            )}
            {step === 1 && (
              <>
                <div className="stack" style={{ gap: 6 }}><Eyebrow tone="primary">{t('Training plan')}</Eyebrow><h1 className="title-xl">{t('Choose your plan.')}</h1></div>
                <div className="grid g-2">
                  {data.plans.map((p: any) => (
                    <button key={p.id} type="button" className={`card plan-card ${planId === p.id ? 'selected' : ''}`} onClick={() => setPlanId(p.id)} aria-pressed={planId === p.id}>
                      <div className="row between" style={{ width: '100%' }}><Eyebrow>{tx('{0} pace', p.pace)}</Eyebrow>{p.certification && <span className="badge accent">Cert.</span>}</div>
                      <strong style={{ fontSize: 17 }}>{p.name}</strong>
                      <span className="muted" style={{ fontSize: 14 }}>{p.tagline}</span>
                      <span className="subtle" style={{ fontSize: 13 }}>{p.is_custom ? t('Pick your modules') : t('{0} modules · ~{1} h/week', p.module_ids.length, p.weekly_hours)}</span>
                    </button>
                  ))}
                </div>
                {!plan?.is_custom && (
                  <div className="stack" style={{ gap: 10 }}>
                    <div className="stack" style={{ gap: 4 }}><Eyebrow tone="primary">{t('Your path')}</Eyebrow><h2 className="title-md">{t('Do you want to learn SQL first?')}</h2></div>
                    <div className="grid g-2">
                      <button type="button" className={`card plan-card ${!sql ? 'selected' : ''}`} onClick={() => setSql(false)} aria-pressed={!sql}>
                        <strong style={{ fontSize: 17 }}>{t('dbt Analytics Engineer only')}</strong>
                        <span className="muted" style={{ fontSize: 14 }}>{t('You already write SQL. Go straight to dbt.')}</span>
                        <span className="subtle" style={{ fontSize: 13 }}>{t('{0} modules', baseIds.length)}</span>
                      </button>
                      <button type="button" className={`card plan-card ${sql ? 'selected' : ''}`} onClick={() => setSql(true)} aria-pressed={sql}>
                        <strong style={{ fontSize: 17 }}>{t('dbt + SQL Bootcamp')}</strong>
                        <span className="muted" style={{ fontSize: 14 }}>{t('A full SQL course comes first, then the dbt chapters.')}</span>
                        <span className="subtle" style={{ fontSize: 13 }}>{t('{0} modules', baseIds.length + sqlIds.length)}</span>
                      </button>
                    </div>
                  </div>
                )}
                {plan?.is_custom && (
                  <div className="card">
                    <div className="eyebrow" style={{ marginBottom: 12 }}>{t('Select modules')}</div>
                    {data.modules.map((m: any) => (
                      <label key={m.id} className="row" style={{ padding: '6px 0', fontSize: 14, cursor: 'pointer' }}>
                        <input type="checkbox" checked={custom.includes(m.id)} onChange={() => setCustom(custom.includes(m.id) ? custom.filter((x) => x !== m.id) : [...custom, m.id])} />
                        <span className="mono subtle" style={{ fontSize: 12 }}>{m.ord > 100 ? `S${pad2(m.ord - 100)}` : pad2(m.ord)}</span>{m.title}
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <div className="stack" style={{ gap: 6 }}><Eyebrow tone="primary">{t('Pace & goal')}</Eyebrow><h1 className="title-xl">{t('How much time can you invest?')}</h1></div>
                <div className="grid g-2">
                  <div className="field"><label htmlFor="hours">{t('Hours per week')}</label><input id="hours" className="input" type="number" min={1} max={40} placeholder={String(plan?.weekly_hours)} value={hours} onChange={(e) => setHours(e.target.value ? Number(e.target.value) : '')} /></div>
                  <div className="field"><label htmlFor="target">{t('Target certification date (optional)')}</label><input id="target" className="input" type="date" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
                </div>
              </>
            )}
            {error && <div className="alert error" role="alert">{error}</div>}
            <div className="row">
              {step > 0 && <button className="btn btn-secondary" onClick={() => setStep(step - 1)}><Icon name="back" size={16} /> {t('Back')}</button>}
              <div className="grow" />
              {step < 2 ? <button className="btn btn-primary" disabled={step === 1 && plan?.is_custom && !custom.length} onClick={() => setStep(step + 1)}>{t('Continue')} <Icon name="arrow" size={16} /></button>
                : <button className="btn btn-accent btn-lg" disabled={busy || !moduleIds.length} onClick={submit}>{busy ? t('Preparing your session…') : t('Start my learning path')}</button>}
            </div>
          </div>

          <aside className="card ink stack-lg" style={{ position: 'sticky', top: 90 }}>
            <div className="stack" style={{ gap: 4 }}><span className="eyebrow">{t('Your starting point')}</span><h2 className="title-md">{t('Here is your plan.')}</h2></div>
            <dl className="kv" style={{ color: 'var(--hero-text)' }}>
              <dt className="muted">{t('Current level')}</dt><dd>{LEVELS.find((l) => l.id === level)?.label}</dd>
              <dt className="muted">{t('Skills acquired')}</dt><dd>{known.length ? KNOWN.filter(([id]) => known.includes(id)).map(([, l]) => l).join(', ') : '—'}</dd>
              <dt className="muted">{t('Training plan')}</dt><dd>{plan?.name}</dd>
              {!plan?.is_custom && <><dt className="muted">{t('Your path')}</dt><dd>{withSql ? t('dbt + SQL Bootcamp') : t('dbt Analytics Engineer only')}</dd></>}
              <dt className="muted">{t('Final objective')}</dt><dd>{goal || '—'}</dd>
            </dl>
            <div className="grid g-2">
              <Metric value={modules.length} label={t('Modules')} size="md" />
              <Metric value={fmtMinutes(minutes).replace(' 0', '')} label={t('Estimated effort')} size="md" />
            </div>
            <div style={{ fontSize: 14 }}>{tx('At {0}, you finish in about {1} — around {2}.', <strong>{tx('{0} h/week', weekly)}</strong>, <strong>{tx('{0} weeks', weeks)}</strong>, finish.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</div>
          </aside>
        </div>
      </div>
    </div>
  );
}
