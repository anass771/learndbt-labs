import { InlineMarkdown, Markdown } from './Markdown';
import { Icon } from './ui';

import { tx } from '../i18n/tx';
import { t } from '../i18n';
/** A learner's answer: option indexes / positional values, or typed text for fill-in-the-blank questions. */
export type Given = (number | string)[];

export interface Q {
  id: string; type: string; prompt: string; code: string | null; options: string[]; multiple: boolean;
  extra?: { right?: string[]; blanks?: number; choose?: number };
  answer?: number[]; blanks?: string[][]; explanation?: string; given?: Given; correct?: boolean;
}

/** Labels follow the formats of the real dbt certification exam. */
const TYPE_LABEL: Record<string, string> = {
  single: t('Multiple choice'), multiple: t('Multiple select'), true_false: t('True / False'), scenario: t('Scenario'), code: 'Code',
  domc: t('DOMC — judge each option YES / NO'), hotspot: t('Hotspot — which line'), ordering: t('Build list — put in order'),
  matching: t('Matching'), fill: t('Fill in the blank'),
};
const L = (i: number) => String.fromCharCode(65 + i);

/** True when the learner gave a complete answer for this question type. */
export function isAnswered(q: Q, v: Given | undefined): boolean {
  if (!v?.length) return false;
  if (q.type === 'domc') return v.length === q.options.length && v.every((x) => x === 0 || x === 1);
  if (q.type === 'matching') return v.length === q.options.length && v.every((x) => typeof x === 'number' && x >= 0);
  if (q.type === 'fill') return v.some((x) => String(x).trim() !== '');
  return true;
}

/** Renders a question. With `review`, shows the correct answer, the learner's answer and the explanation. */
export function Question({ q, index, value, onChange, review, disabled }: {
  q: Q; index: number; value: Given; onChange?: (v: Given) => void; review?: boolean; disabled?: boolean;
}) {
  const locked = disabled || review || !onChange;
  const set = (v: Given) => { if (!locked) onChange!(v); };
  const name = `q-${q.id}`;
  const chooseN = q.extra?.choose ?? (review ? q.answer?.length : undefined);
  return (
    <fieldset className="quiz-q" style={{ border: 0, margin: 0, minWidth: 0 }}>
      <legend className="sr-only">{tx('Question {0}', index + 1)}</legend>
      <div className="row between wrap">
        <span className="q-num">{tx('QUESTION {0}', String(index + 1).padStart(2, '0'))}</span>
        <span className="row wrap" style={{ gap: 6 }}>
          <span className="badge outline">{TYPE_LABEL[q.type] ?? q.type}{q.type === 'multiple' && chooseN ? t(' — choose {0}', chooseN) : ''}</span>
          {review && (q.correct ? <span className="badge success"><Icon name="check" size={12} /> {t('Correct')}</span> : <span className="badge error"><Icon name="x" size={12} /> {t('Incorrect')}</span>)}
        </span>
      </div>
      <Markdown source={q.prompt} className="prose q-prompt" />
      {q.code && <Markdown source={'```' + (/^\s*(models|sources|version|snapshots|exposures)\s*:/m.test(q.code) ? 'yaml' : q.code.startsWith('dbt') ? 'bash' : 'sql') + '\n' + q.code + '\n```'} className="prose q-code" />}
      <Body q={q} value={value} set={set} locked={!!locked} review={!!review} name={name} />
      {review && <Solution q={q} />}
      {review && q.explanation && <div className="explain"><strong>{t('Why')}</strong><Markdown source={q.explanation} className="prose" /></div>}
    </fieldset>
  );
}

function Body({ q, value, set, locked, review, name }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean; review: boolean; name: string }) {
  switch (q.type) {
    case 'domc': return <Domc q={q} value={value} set={set} locked={locked} review={review} />;
    case 'ordering': return <Ordering q={q} value={value} set={set} locked={locked} />;
    case 'matching': return <Matching q={q} value={value} set={set} locked={locked} review={review} />;
    case 'fill': return <Fill q={q} value={value} set={set} locked={locked} />;
    default: return <Choices q={q} value={value} set={set} locked={locked} review={review} name={name} code={q.type === 'hotspot'} />;
  }
}

/** Single / multiple choice and hotspot (one line of code). */
function Choices({ q, value, set, locked, review, name, code }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean; review: boolean; name: string; code: boolean }) {
  const multiple = q.type === 'multiple' || q.multiple;
  const toggle = (i: number) => {
    if (multiple) set(value.includes(i) ? value.filter((x) => x !== i) : [...value, i].sort());
    else set([i]);
  };
  return (
    <div className={`stack ${code ? 'hotspot' : ''}`} style={{ gap: code ? 2 : 8 }}>
      {q.options.map((o, i) => {
        const selected = value.includes(i);
        const isAnswer = review && q.answer?.includes(i);
        const cls = review ? (isAnswer ? 'correct' : selected ? 'wrong' : '') : selected ? 'selected' : '';
        if (code && !o.replace(/^\s*\d+\|?\s*/, '').trim()) {
          return <div key={i} className="hotspot-blank">{o}</div>;
        }
        return (
          <label key={i} className={`choice ${code ? 'code-line' : ''} ${cls}`}>
            <input type={multiple ? 'checkbox' : 'radio'} name={name} checked={selected} onChange={() => toggle(i)} disabled={locked} />
            {!code && <span className="opt-letter">{L(i)}</span>}
            <span className="grow">{code ? <code>{o}</code> : <InlineMarkdown source={o} />}</span>
            {review && isAnswer && <span className="mark-ok" role="img" aria-label={t('Correct answer')}><Icon name="ok" size={18} /></span>}
            {review && selected && !isAnswer && <span className="mark-ko" role="img" aria-label={t('Your answer')}><Icon name="ko" size={18} /></span>}
          </label>
        );
      })}
    </div>
  );
}

/**
 * Discrete-option multiple choice, with the rules of the real exam: the options appear one at a time, the learner
 * answers YES or NO, and an answered option cannot be changed. In review, every option is shown with the answer.
 */
function Domc({ q, value, set, locked, review }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean; review: boolean }) {
  const cur: number[] = q.options.map((_, i) => (value[i] === 0 || value[i] === 1 ? (value[i] as number) : -1));
  // The current option is the first one not yet answered (answers are given in order).
  const next = cur.findIndex((v) => v === -1);
  const shown = review || locked ? q.options.length : next === -1 ? q.options.length : next + 1;
  const choose = (i: number, v: number) => { if (i !== next) return; const n = [...cur]; n[i] = v; set(n.slice(0, i + 1)); };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {!review && !locked && <p className="hint" style={{ margin: 0 }}>{t('Exam rules: one option at a time, YES or NO, and you cannot go back.')}</p>}
      {q.options.slice(0, shown).map((o, i) => {
        const right = review ? q.answer?.[i] : undefined;
        const ok = review && cur[i] === right;
        const done = cur[i] !== -1 && !review;
        const active = !review && !locked && i === next;
        return (
          <div key={i} className={`choice domc ${review ? (ok ? 'correct' : 'wrong') : ''} ${done ? 'answered' : ''} ${active ? 'current' : ''}`} role="group" aria-label={t('Option {0}', L(i))}>
            <span className="opt-letter">{L(i)}</span>
            <span className="grow"><InlineMarkdown source={o} /></span>
            <span className="yesno">
              {[1, 0].map((v) => (done && cur[i] !== v ? null : (
                <button key={v} type="button" className={`${cur[i] === v ? 'on' : ''} ${review && right === v ? 'is-answer' : ''}`} aria-pressed={cur[i] === v} disabled={!active} onClick={() => choose(i, v)}>
                  {v ? t('YES') : t('NO')}
                </button>
              )))}
            </span>
            {done && <span className="domc-lock" role="img" aria-label={t('Answer locked')}><Icon name="lock" size={15} /></span>}
          </div>
        );
      })}
      {!review && !locked && shown < q.options.length && (
        <div className="domc-hidden" aria-live="polite"><Icon name="eye" size={15} /> {tx('{0} more option{1}: the next one appears after you answer option {2}.', q.options.length - shown, q.options.length - shown > 1 ? 's' : '', L(shown - 1))}</div>
      )}
      {!review && !locked && next === -1 && <p className="hint" style={{ margin: 0 }}><Icon name="check" size={13} />{tx(' All {0} options answered.', q.options.length)}</p>}
    </div>
  );
}

/** Build list: put the items in order with the arrow buttons. */
function Ordering({ q, value, set, locked }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean }) {
  const order = value.length === q.options.length ? (value as number[]) : q.options.map((_, i) => i);
  const move = (pos: number, d: number) => {
    const next = [...order];
    const j = pos + d;
    if (j < 0 || j >= next.length) return;
    [next[pos], next[j]] = [next[j], next[pos]];
    set(next);
  };
  return (
    <div className="stack" style={{ gap: 6 }}>
      <ol className="order-list">
        {order.map((item, pos) => (
          <li key={item} className="choice">
            <span className="opt-letter">{String.fromCharCode(97 + item)}</span>
            <span className="grow"><InlineMarkdown source={q.options[item]} /></span>
            {!locked && <span className="row" style={{ gap: 2 }}>
              <button type="button" className="icon-btn" disabled={pos === 0} onClick={() => move(pos, -1)} aria-label={t('Move {0} up', String.fromCharCode(97 + item))}><Icon name="up" size={16} /></button>
              <button type="button" className="icon-btn" disabled={pos === order.length - 1} onClick={() => move(pos, 1)} aria-label={t('Move {0} down', String.fromCharCode(97 + item))}><Icon name="down" size={16} /></button>
            </span>}
          </li>
        ))}
      </ol>
      {!locked && value.length !== q.options.length && <button type="button" className="btn btn-neutral btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => set(order)}>{t('Keep this order as my answer')}</button>}
    </div>
  );
}

/** Matching: one right-hand item (A, B, …) for every left-hand item (1, 2, …). */
function Matching({ q, value, set, locked, review }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean; review: boolean }) {
  const right = q.extra?.right ?? [];
  const cur = q.options.map((_, i) => (typeof value[i] === 'number' ? (value[i] as number) : -1));
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="match-grid">
        {q.options.map((o, i) => {
          const ok = review && cur[i] === q.answer?.[i];
          return (
            <div key={i} className={`choice match-row ${review ? (ok ? 'correct' : 'wrong') : ''}`}>
              <span className="opt-letter">{i + 1}</span>
              <span className="grow"><InlineMarkdown source={o} /></span>
              <select className="select" style={{ width: 'auto', minWidth: 90, height: 36 }} value={cur[i]} disabled={locked} aria-label={t('Match for item {0}', i + 1)}
                onChange={(e) => { const next = [...cur]; next[i] = Number(e.target.value); set(next); }}>
                <option value={-1}>—</option>
                {right.map((_, j) => <option key={j} value={j}>{L(j)}</option>)}
              </select>
            </div>
          );
        })}
      </div>
      <ul className="match-right">
        {right.map((r, j) => <li key={j}><span className="opt-letter">{L(j)}</span><InlineMarkdown source={r} /></li>)}
      </ul>
    </div>
  );
}

/** Fill in the blank: one text field per blank. */
function Fill({ q, value, set, locked }: { q: Q; value: Given; set: (v: Given) => void; locked: boolean }) {
  const n = q.extra?.blanks ?? q.blanks?.length ?? 1;
  return (
    <div className="row wrap" style={{ gap: 8 }}>
      {Array.from({ length: n }, (_, i) => (
        <input key={i} className="input mono" style={{ maxWidth: 320 }} value={String(value[i] ?? '')} disabled={locked} aria-label={n > 1 ? `Blank ${i + 1}` : t('Your answer')}
          placeholder={n > 1 ? `Blank ${i + 1}` : t('Type your answer')} onChange={(e) => { const next = Array.from({ length: n }, (_, k) => String(value[k] ?? '')); next[i] = e.target.value; set(next); }} />
      ))}
    </div>
  );
}

/** The expected answer, written out for formats where colours alone are not enough. */
export function Solution({ q }: { q: Q }) {
  const a = q.answer ?? [];
  let text = '';
  if (q.type === 'domc') text = q.options.map((_, i) => `${L(i)}: ${a[i] ? 'YES' : 'NO'}`).join(' · ');
  else if (q.type === 'ordering') text = a.map((i) => String.fromCharCode(97 + i)).join(', ');
  else if (q.type === 'matching') text = a.map((r, i) => `${i + 1}-${L(r)}`).join(', ');
  else if (q.type === 'fill') text = (q.blanks ?? []).map((b) => b.join(' / ')).join('  ·  ');
  else if (q.type === 'hotspot') text = a.map((i) => `line ${(q.options[i]?.match(/^\s*(\d+)/)?.[1]) ?? i + 1}`).join(', ');
  else text = a.map(L).join(', ');
  return text ? <div className="solution"><strong>{t('Correct answer:')}</strong> <code>{text}</code></div> : null;
}
