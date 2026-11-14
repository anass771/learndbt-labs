import { useEffect, useState } from 'react';
import { useApi } from '../lib/hooks';
import { highlight } from './Markdown';
import { InlineMarkdown } from './Markdown';
import { ResetDbButton, SqlExerciseCard, type SqlExercise } from './SqlRunner';
import { Icon } from './ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
interface Group { id: string; lesson: string; title: string; concept: string; syntax?: string; label?: string }

/**
 * The practice lab at the end of a Chapter 4 section: a reminder of the concept, its syntax, then exercises where the
 * learner writes the whole query (one at a time). The synthesis lesson holds the three hard synthesis labs.
 */
export default function LessonSql({ lessonId }: { lessonId: string }) {
  const { data, reload } = useApi<{ groups: Group[]; exercises: SqlExercise[] }>(`/sql?lesson=${encodeURIComponent(lessonId)}`);
  const group = data?.groups.find((g) => g.lesson === lessonId);
  const list = data && group ? data.exercises.filter((e) => e.group === group.id) : [];
  const [i, setI] = useState<number | null>(null);
  useEffect(() => { if (list.length && i === null) { const k = list.findIndex((e) => !e.solved); setI(k === -1 ? 0 : k); } }, [list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !group || !list.length) return null;
  const cur = Math.min(i ?? 0, list.length - 1);
  const ex = list[cur];
  const synthesis = group.id === 'synthesis';
  const solved = list.filter((e) => e.solved).length;
  return (
    <section className={`sql-lab ${synthesis ? 'synthesis' : ''}`} aria-label={synthesis ? t('Synthesis labs') : t('Practice lab {0}', group.label ?? group.id)}>
      <div className="sql-lab-head">
        <span className="sql-ex-tile" aria-hidden="true"><Icon name={synthesis ? 'star' : 'lab'} size={17} /></span>
        <div className="grow">
          <b>{synthesis ? t('Synthesis labs · Chapter 4') : t('Practice lab {0} · {1}', group.label ?? group.id, group.title)}</b>
          <small>{tx('{0} {1} · write the full query · checked automatically · {2} solved', list.length, synthesis ? t('hard labs') : t('exercise{0}', list.length > 1 ? 's' : ''), solved)}</small>
        </div>
        <ol className="sql-steps" aria-label={t('Exercises')}>
          {list.map((e, k) => (
            <li key={e.id}><button type="button" className={`${k === cur ? 'on' : ''} ${e.solved ? 'ok' : ''}`} aria-current={k === cur ? 'step' : undefined} aria-label={`${e.title}${e.solved ? ', solved' : ''}`} title={e.title} onClick={() => setI(k)}>{e.solved && k !== cur ? <Icon name="check" size={13} /> : k + 1}</button></li>
          ))}
        </ol>
      </div>
      {!synthesis && (
        <div className="sql-lab-intro">
          <div><span className="eyebrow">{t('Concept')}</span><p><InlineMarkdown source={group.concept} /></p></div>
          {group.syntax && <div><span className="eyebrow">{t('Syntax')}</span><pre data-lang="sql"><code dangerouslySetInnerHTML={{ __html: highlight(group.syntax, 'sql') }} /></pre></div>}
        </div>
      )}
      <SqlExerciseCard key={ex.id} ex={ex} label={`${synthesis ? `Synthesis lab ${cur + 1}` : `Exercise ${cur + 1}`} · ${ex.title}`}
        onSolved={reload} onNext={cur < list.length - 1 ? () => setI(cur + 1) : undefined} />
      <div className="sql-lab-foot"><span className="hint">{t('The practice database runs in your browser: nothing to install, nothing to break.')}</span><ResetDbButton /></div>
    </section>
  );
}
