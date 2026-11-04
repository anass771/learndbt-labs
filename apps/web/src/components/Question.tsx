import { CodeBlock } from './Markdown';
import { Icon } from './ui';

export interface Q { id: string; type: string; prompt: string; code: string | null; options: string[]; multiple: boolean; answer?: number[]; explanation?: string; given?: number[]; correct?: boolean }

const TYPE_LABEL: Record<string, string> = { single: 'Single choice', multiple: 'Multiple choice', true_false: 'True / False', scenario: 'Scenario', code: 'Code' };

/** Renders a question. With `review`, shows the correct answer, the learner's answer and the explanation. */
export function Question({ q, index, value, onChange, review, disabled }: {
  q: Q; index: number; value: number[]; onChange?: (v: number[]) => void; review?: boolean; disabled?: boolean;
}) {
  const toggle = (i: number) => {
    if (!onChange || disabled) return;
    if (q.multiple) onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort());
    else onChange([i]);
  };
  const name = `q-${q.id}`;
  return (
    <fieldset className="quiz-q" style={{ border: 0, margin: 0, minWidth: 0 }}>
      <legend className="sr-only">Question {index + 1}</legend>
      <div className="row between">
        <span className="q-num">QUESTION {String(index + 1).padStart(2, '0')}</span>
        <span className="row" style={{ gap: 6 }}>
          <span className="badge outline">{TYPE_LABEL[q.type] ?? q.type}</span>
          {q.multiple && <span className="badge primary">Select all that apply</span>}
          {review && (q.correct ? <span className="badge success"><Icon name="check" size={12} /> Correct</span> : <span className="badge error"><Icon name="x" size={12} /> Incorrect</span>)}
        </span>
      </div>
      <div className="q-prompt">{q.prompt}</div>
      {q.code && <div className="q-code"><CodeBlock code={q.code} lang={/^\s*(models|sources|version|snapshots|exposures)\s*:/m.test(q.code) ? 'yaml' : q.code.startsWith('dbt') ? 'bash' : 'sql'} /></div>}
      <div className="stack" style={{ gap: 8 }}>
        {q.options.map((o, i) => {
          const selected = value.includes(i);
          const isAnswer = review && q.answer?.includes(i);
          const cls = review ? (isAnswer ? 'correct' : selected ? 'wrong' : '') : selected ? 'selected' : '';
          return (
            <label key={i} className={`choice ${cls}`}>
              <input type={q.multiple ? 'checkbox' : 'radio'} name={name} checked={selected} onChange={() => toggle(i)} disabled={disabled || review} />
              <span className="grow">{o}</span>
              {review && isAnswer && <span className="mark-ok" aria-label="Correct answer">✓</span>}
              {review && selected && !isAnswer && <span className="mark-ko" aria-label="Your answer">✗</span>}
            </label>
          );
        })}
      </div>
      {review && q.explanation && <div className="explain"><strong>Why: </strong>{q.explanation}</div>}
    </fieldset>
  );
}
