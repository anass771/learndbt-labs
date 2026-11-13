import { Link } from 'react-router-dom';
import { fmtMinutes } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, Loading, Progress, StatusIcon } from '../components/ui';

/** The SQL Bootcamp: a complete SQL course in French, in three levels and three projects, open whatever the learner's plan. */
export default function Bootcamp() {
  useCrumbs([{ label: 'SQL Bootcamp' }]);
  const { data: d, error, reload } = useApi<any>('/tracks/sql-bootcamp');
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const pct = d.lessons.total ? Math.round((d.lessons.done / d.lessons.total) * 100) : 0;
  return (
    <div className="page bootcamp">
      <header className="today-head">
        <div>
          <div className="eyebrow primary">SQL Bootcamp · cours en français</div>
          <h1 className="title-xl" style={{ marginTop: 4 }}>SQL, de la première requête au data warehouse.</h1>
          <p className="lede" style={{ margin: '6px 0 0' }}>Trois niveaux, puis trois projets guidés. Les exemples s'exécutent dans le navigateur et chaque section se termine par un lab où tu écris la requête complète.</p>
        </div>
        {d.continue && (
          <div className="today-continue">
            <Link to={`/app/lessons/${d.continue.lesson}`} className="btn btn-primary btn-lg">{d.lessons.done ? 'Continuer' : 'Commencer'} <Icon name="arrow" size={16} /></Link>
            <span className="hint">{d.continue.title}</span>
          </div>
        )}
      </header>
      <section className="card bootcamp-stats">
        <div><b className="num">{pct}%</b><span>du cours</span></div>
        <div><b className="num">{d.lessons.done}/{d.lessons.total}</b><span>leçons lues</span></div>
        <div><b className="num">{d.exercises.solved}/{d.exercises.total}</b><span>exercices SQL réussis</span></div>
        <div className="grow"><Progress value={pct} label="Progression du SQL Bootcamp" /></div>
      </section>
      {d.levels.map((lv: any) => (
        <section key={lv.phase} className="card flush bootcamp-level">
          <div className="bootcamp-level-head">
            <h2 className="title-md">{lv.title}</h2>
            <span className="hint">{lv.chapters.length} chapitre{lv.chapters.length > 1 ? 's' : ''} · {fmtMinutes(lv.chapters.reduce((a: number, c: any) => a + c.minutes, 0))}</span>
          </div>
          {lv.chapters.map((c: any) => (
            <Link key={c.id} to={`/app/modules/${c.id}`} className="bootcamp-chapter">
              <StatusIcon status={c.pct === 100 ? 'completed' : c.pct > 0 ? 'in_progress' : 'available'} small />
              <span className="bootcamp-num num">{c.number <= 34 ? c.number : 'P'}</span>
              <div className="grow">
                <b>{c.title}</b>
                <span className="muted">{c.summary}</span>
              </div>
              <span className="hint bootcamp-meta">{c.lessons.completed}/{c.lessons.total} leçons{c.sql ? ` · ${c.sql.solved}/${c.sql.total} exercices` : ''} · {fmtMinutes(c.minutes)}</span>
              <Icon name="next" size={16} />
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}
