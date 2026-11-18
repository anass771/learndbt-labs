import { Link } from 'react-router-dom';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { LandingHeader, LandingFooter, Shot } from './LandingChrome';
import { DEMO } from './demoData';
import PromoVideo from '../../components/PromoVideo';

const DEMO_COUNT = DEMO.reduce((n, g) => n + g.items.length, 0);
import { tx } from '../../i18n/tx';
import { t } from '../../i18n';
import '../../styles/landing.css';

/**
 * Public home page. Light, static (no animation) and independent from the app theme:
 * everything is styled by styles/landing.css, scoped under `.lp`.
 * Figures come from /api/catalog, so they follow the content.
 */

// The curriculum shown as five steps: which book parts each step groups.
const STEPS: { phases: number[]; title: string; text: string; tone: string }[] = [
  { phases: [0, 1], title: 'Foundations', text: 'SQL, Git, command line, YAML and Jinja.', tone: '' },
  { phases: [2], title: 'Models & sources', text: 'Your first project, the DAG, materializations.', tone: 'v' },
  { phases: [3, 4], title: 'Tests & governance', text: 'Data tests, unit tests, contracts, versions.', tone: 't' },
  { phases: [5, 6, 7], title: 'Pipelines', text: 'Docs, state, CI: from development to production.', tone: '' },
  { phases: [8, 9], title: 'Mock exams', text: '65 questions, 120 minutes, a score per domain.', tone: 'v' },
];
// Centre of each step's circle, in the units of the curve below (viewBox 1100 × 520): every circle sits ON the line,
// and everything is placed in percentages so the line and the circles scale together on any screen width.
const CURVE_W = 1100, CURVE_H = 520;
const STEP_DOTS = [[60, 330], [300, 120], [514, 320], [737, 110], [900, 330]];
const stepStyle = (i: number) => ({ left: `${((STEP_DOTS[i][0] - 27) / CURVE_W) * 100}%`, top: `${((STEP_DOTS[i][1] - 27) / CURVE_H) * 100}%` });

export default function Landing() {
  const { data } = useApi<any>('/catalog');
  const { user } = useAuth();
  const c = data?.counts;
  const domains: any[] = [...(data?.certification ?? [])].filter((d) => d.weight > 0).sort((a, b) => b.weight - a.weight);
  // the book's chapters only (parts 0–IX); the SQL Bootcamp parts come after
  const modules: any[] = (data?.modules ?? []).filter((m: any) => m.phase <= 9);
  const sqlMods = (data?.modules ?? []).filter((m: any) => m.phase > 9).length;
  const parts = (data?.phases ?? []).filter((p: any) => p.phase <= 9).length || 10;
  const cta = user ? { to: '/app', label: t('Open my dashboard') } : { to: '/register', label: t('Request access') };

  // chapter range of a step = positions (book order) of the chapters of its parts
  const range = (phases: number[]) => {
    const idx = modules.map((m, i) => (phases.includes(m.phase) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return '';
    return idx[0] === idx[idx.length - 1] ? tx('Chapter {0}', idx[0]) : tx('Chapters {0} – {1}', idx[0], idx[idx.length - 1]);
  };

  return (
    <div className="lp">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <LandingHeader />

      <div className="l-hero"><div className="l-wrap">
        <div>
          <span className="kick">{t('dbt Analytics Engineer certification')}</span>
          <h1>{tx('Learn dbt {0} Pass the exam with confidence.', <em>{t('by building.')}</em>)}</h1>
          <p className="l-lede">{t('A real dbt project in your browser, labs that check your work, three timed mock exams. You see your progress, domain by domain.')}</p>
          <div className="cta">
            <Link className="l-btn g l" to={cta.to}>{cta.label} →</Link>
            <a className="l-btn l" href="#programme">{t('See the curriculum')}</a>
          </div>
          <div className="fine"><span>{t('French and English')}</span><span>{t('Official 2026 guide · dbt Core 1.11')}</span><span>{t('Files saved automatically')}</span></div>
        </div>
        <div className="art">
          <div className="stage">
            <div className="disc" /><div className="disc2" />
            <div className="plate"><img className="man" src="/landing/learner.webp" width={1200} height={800} alt={t('A learner celebrating in front of the platform dashboard')} /></div>
            <div className="note n1">{t('1 known warning 👀')}</div>
            <div className="stamp"><div><b>100 %</b><span>{tx('ready for{0}the exam', <br />)}</span></div></div>
            <div className="l-badge b-a"><i>✓</i> {t('14 data tests')}</div>
            <div className="l-badge b-b"><i>★</i> {t('Mock exam passed')}</div>
          </div>
        </div>
      </div></div>

      {domains.length > 0 && (
        <div className="strip"><div className="l-wrap"><div className="l-row">
          {domains.map((d) => <span className="l-chip" key={d.id}><b>{String(d.code).padStart(2, '0')}</b> {d.name} · {d.weight} %</span>)}
        </div></div></div>
      )}

      <section id="video" style={{ paddingBottom: 0 }}><div className="l-wrap">
        <div className="sh c"><span className="kick">{t('See it first')}</span><h2>{tx('The platform, {0}', <em>{t('in four minutes.')}</em>)}</h2></div>
        <PromoVideo />
      </div></section>

      <section className="demo" id="demo"><div className="l-wrap">
        <div className="sh c"><span className="kick">{t('The platform in action')}</span><h2>{tx('This is what you do, {0}', <em>{t('day after day.')}</em>)}</h2><p className="sub">{t('Real screenshots of the platform: you already know where you are heading.')}</p></div>
        {[
          ['today', '1 · Your day', 'A mission of the day, a clear path.', 'Every morning, the platform tells you what to do and how long it takes.', ['Spaced review of your mistakes', "This week's lessons, labs and quizzes", 'Exam date and countdown']],
          ['lesson', '2 · Learn', 'Short lessons, step by step.', 'Analogies, examples, and a quiz at the end of each chapter. Everything in French or English.', ['One idea at a time, with analogies, examples and code.', 'English ↔ French glossary in tooltips', 'Notes and highlights to keep']],
          ['cert', '3 · Prepare', 'An honest readiness score.', 'Progress, quizzes, labs, mock exams and regularity: you see your level, domain by domain.', ['Progress per exam domain', 'Error Notebook that empties over time', 'Timed mock exams']],
        ].map(([img, step, title, text, items], i) => (
          <div className={`rowd ${i % 2 ? 'rev' : ''}`} key={img as string}>
            <div className="txt"><span className="step">{t(step as string)}</span><h3>{t(title as string)}</h3><p>{t(text as string)}</p><ul>{(items as string[]).map((x) => <li key={x}>{t(x)}</li>)}</ul></div>
            <div className="frame"><div className="fb"><i /><i /><i /></div><Shot name={img as string} alt={t(title as string)} /></div>
          </div>
        ))}
        <div style={{ textAlign: 'center' }}><Link className="l-btn g l" to="/demo">{tx('Explore all {0} features', DEMO_COUNT)} →</Link></div>
      </div></section>

      <section id="programme"><div className="l-wrap">
        <div className="sh c"><span className="kick">{t('Your path')}</span><h2>{tx('From the first {0} to the mock exam.', <em>select</em>)}</h2><p className="sub">{t('A guided path: short lessons, labs and a quiz at every step.')}</p></div>
        <div className="path">
          <svg className="line" viewBox={`0 0 ${CURVE_W} ${CURVE_H}`} preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="lp-pg" x1="0" x2="1"><stop offset="0" stopColor="#ff8a57" /><stop offset=".5" stopColor="#6a58e6" /><stop offset="1" stopColor="#0a8fb0" /></linearGradient></defs>
            <path d="M60 330 C180 330 197 120 300 120 C411 120 411 320 514 320 C626 320 634 110 737 110 C823 110 860 330 900 330" fill="none" stroke="url(#lp-pg)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="2 12" /></svg>
          {STEPS.map((s, i) => (
            <div key={s.title} className={`cp ${s.tone}`} style={stepStyle(i)}>
              <div className="l-dot">{i === STEPS.length - 1 ? '★' : i + 1}</div>
              <h4>{t(s.title)}</h4><p>{t(s.text)}</p><small>{range(s.phases)}</small>
            </div>
          ))}
        </div>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="l-wrap">
        <div className="ed">
          <div><div className="l-num">01</div><h3>{t('Practice first')}</h3><p>{tx('Every idea ends with a lab in a real dbt project. You write SQL, run {0}, read the errors.', <code>dbt build</code>)}</p></div>
          <div><div className="l-num">02</div><h3>{t('Checked right away')}</h3><p>{t('Files, compiled SQL, the DAG, DuckDB data and tests are checked automatically. Hints come step by step.')}</p></div>
          <div><div className="l-num">03</div><h3>{t('A score that does not lie')}</h3><p>{t('Progress, quizzes, labs, mock exams and regularity: you know exactly what to revise before the big day.')}</p></div>
        </div>
      </div></section>

      <section style={{ background: 'linear-gradient(180deg,transparent,var(--paper2) 18%,var(--paper2) 82%,transparent)' }}><div className="l-wrap split">
        <div className="ide" aria-hidden="true"><div className="tb"><i /><i /><i /></div><div className="body">
          <div className="tree"><div>▾ models</div><div style={{ paddingLeft: 10 }}>▾ staging</div><div className="l-on" style={{ marginLeft: 20 }}>stg_orders.sql</div><div style={{ paddingLeft: 20 }}>_sources.yml</div><div style={{ paddingLeft: 10 }}>▸ marts</div></div>
          <pre><span className="cm">-- stg_orders.sql</span>{'\n'}<span className="k">select</span>{'\n'}    id <span className="k">as</span> order_id,{'\n'}    customer_id,{'\n'}    order_date,{'\n'}    status{'\n'}<span className="k">from</span> {'{{ '}<span className="s">source(&apos;jaffle_shop&apos;,&apos;orders&apos;)</span>{' }}'}</pre>
          <div className="l-term"><span style={{ color: '#9aa4ff' }}>learner</span>$ dbt build -s +fct_orders<br /><span style={{ color: '#8d8b99' }}>Running 3 models, 4 data tests…</span><br /><span className="l-ok">✓ PASS=7 WARN=0 ERROR=0</span></div></div></div>
        <div><span className="kick">{t('The workshop')}</span><h2>{tx('A full VS Code, {0}', <em>{t('at home, in your browser.')}</em>)}</h2><p className="sub">{t('Nothing to install. Your environment is isolated, and your work is saved and versioned continuously.')}</p>
          <ul className="ticks"><li><span>{tx('{0} with dbt, Git and DuckDB.', <b>{t('A real terminal')}</b>)}</span></li><li><span>{tx('{0} with autocompletion.', <b>{t('SQL/YAML editor')}</b>)}</span></li><li><span>{tx('{0}: go back whenever you want.', <b>{t('Version history')}</b>)}</span></li></ul>
          <Link className="l-btn p" to="/paths">{t('Discover a lab')} →</Link></div>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="l-wrap"><div className="bonus">
        <div><span className="tag">{t('★ Optional')}</span>
          <h3>{tx('The SQL Bootcamp, {0}', <em>{t('optional.')}</em>)}</h3>
          <p>{t('Starting from zero in SQL? You choose it when you start: a full course comes first, then the dbt chapters. Already comfortable with SQL? Go straight to dbt.')}</p>
          <p style={{ margin: 0, fontSize: 15 }}>{tx('From your first {0} to window functions, with exercises that run in your browser.', <code>SELECT</code>)}</p>
          <div className="nums"><div><b>{sqlMods || '—'}</b><span>{t('modules')}</span></div><div><b>3</b><span>{t('levels + projects')}</span></div></div></div>
        <div className="frame"><div className="fb"><i /><i /><i /></div><Shot name="sqllab" alt={t('SQL exercises in your browser')} /></div>
      </div></div></section>

      <div className="numbers"><div className="l-wrap g">
        <div><b>{data ? modules.length : '—'}</b><span>{tx('chapters of the dbt-bible, in {0} parts', parts)}</span></div>
        <div><b>{c?.questions ?? '—'}</b><span>{t('quiz questions with explanations')}</span></div>
        <div><b>3</b><span>{t('timed mock exams')}</span></div>
        <div><b>{domains.length || 7}</b><span>{t('exam domains covered')}</span></div>
      </div></div>

      <section><div className="l-wrap">
        <div className="sh c"><span className="kick">{t('Mock exam')}</span><h2>{tx('Rehearse {0} before the day.', <em>{t('exam day')}</em>)}</h2><p className="sub">{t('Same duration, same question format, detailed correction.')}</p></div>
        <div className="ticket">
          <div className="l"><small>{t('Mock exam no. 1')}</small><h3>dbt Analytics Engineering</h3>
            <div className="q"><b>{tx('A {0} test fails in {1}. What happens to a child that reads both parents of the test?', <code>relationships</code>, <code>dbt build</code>)}</b>
              <div className="o"><i />{t('It is built normally')}</div><div className="o l-on"><i />{t('It is skipped (SKIP)')}</div><div className="o"><i />{t('It is built, then dropped')}</div></div></div>
          <div className="r"><div><b>65</b><br />{t('questions')}</div><div><b>120</b><br />{t('minutes')}</div><div><b>65 %</b><br />{t('to pass')}</div><Link className="l-btn g" to={cta.to}>{t('Try it')} →</Link></div>
        </div>
      </div></section>

      <section style={{ paddingTop: 20 }}><div className="l-wrap">
        <div className="sh"><span className="kick">{t('Who it is for')}</span><h2>{t('Whatever your starting point.')}</h2></div>
        <div className="who">
          <div className="wc"><span className="em">📈</span><h3>{t('Data analyst')}</h3><p>{t('You write SQL every day and want to structure your work with dbt.')}</p><span className="tg">{t('Analytics Engineer path')} →</span></div>
          <div className="wc"><span className="em">🛠️</span><h3>{t('Data engineer')}</h3><p>{t('You know pipelines and you are aiming for the certification, fast and well.')}</p><span className="tg">{t('Certification path')} →</span></div>
          <div className="wc"><span className="em">🌱</span><h3>{t('Career change')}</h3><p>{t('You start from zero: SQL, Git and the basics, at your own pace.')}</p><span className="tg">{t('Starter path')} →</span></div>
        </div>
      </div></section>

      <section id="faq" style={{ paddingTop: 20 }}><div className="l-wrap">
        <div className="sh c"><span className="kick">{t('FAQ')}</span><h2>{t('Your questions.')}</h2></div>
        <div className="faq">
          <details open><summary>{t('How long does it take to prepare?')}</summary><p>{t('From 3 hours a week (Starter) to 15 hours (Intensive). Your plan is recalculated from your exam date.')}</p></details>
          <details><summary>{t('Do I need to install anything?')}</summary><p>{t('No: VS Code, the terminal, dbt and DuckDB run in your browser.')}</p></details>
          <details><summary>{t('Does the content follow the official guide?')}</summary><p>{t('Yes. Each chapter lists the objectives of the 2026 guide (dbt Core 1.11) that it covers.')}</p></details>
          <details><summary>{t('How do I get access?')}</summary><p>{t('You send a request; our team reviews it and you receive an email.')}</p></details>
        </div>
      </div></section>

      <div className="l-wrap" style={{ paddingBottom: 100 }}><div className="final"><h2>{tx('Ready to {0} your dbt certification?', <em>{t('pass')}</em>)}</h2><p>{t('Request your access today, start tonight.')}</p><Link className="l-btn l" to={cta.to}>{cta.label} →</Link></div></div>

      <LandingFooter />
    </div>
  );
}
