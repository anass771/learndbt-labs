import { Link } from 'react-router-dom';
import { useApi } from '../lib/hooks';
import { ResetDbButton, SqlExerciseCard, type SqlExercise } from './SqlRunner';
import { Icon } from './ui';

/** "Your turn": the SQL exercises of the book's lab for this lesson, run in the browser and checked. */
export default function LessonSql({ lessonId }: { lessonId: string }) {
  const { data, reload } = useApi<{ groups: { id: number; lesson: string; title: string }[]; exercises: SqlExercise[] }>('/sql');
  const group = data?.groups.find((g) => g.lesson === lessonId);
  if (!data || !group) return null;
  const list = data.exercises.filter((e) => e.group === group.id);
  const solved = list.filter((e) => e.solved).length;
  return (
    <section className="lesson-sql" aria-label={`Your turn: ${group.title}`}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <h2 className="title-md row" style={{ gap: 8, margin: 0 }}><Icon name="database" size={20} /> Your turn · Lab {group.id}: {group.title}</h2>
        <div className="row" style={{ gap: 8 }}><span className="hint">{solved} of {list.length} solved</span><ResetDbButton /></div>
      </div>
      <p className="hint" style={{ margin: '4px 0 12px' }}>The book's practice database runs in your browser: write your SQL, run it, then check it. Nothing to install. All the exercises are also on the <Link to={`/app/sql?group=${group.id}`}>SQL practice</Link> page.</p>
      <div className="stack" style={{ gap: 16 }}>
        {list.map((e, i) => <SqlExerciseCard key={e.id} ex={e} index={i} total={list.length} onSolved={reload} />)}
      </div>
    </section>
  );
}
