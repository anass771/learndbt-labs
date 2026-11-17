import { useState, type ReactNode } from 'react';
import { patch } from '../lib/api';
import { toast } from '../lib/auth';
import { Icon } from './ui';

import { t } from '../i18n';

/** What follows a corrected question: the verdict, a link to review it, and (when wrong) the Error Notebook note. */
export function Verdict({ correct, notebookId, children }: { correct: boolean; notebookId?: number | null; children?: ReactNode }) {
  return (
    <div className={`verdict ${correct ? 'ok' : 'bad'}`} role="status">
      <div className="verdict-head"><span className="verdict-icon"><Icon name={correct ? 'check' : 'x'} size={16} /></span>{correct ? t('Correct') : t('Not correct')}</div>
      <p className="verdict-text">{correct ? t('Well done. Read the explanation anyway: it often teaches a second rule.') : t('The correct answer is shown above.')}</p>
      {children}
      {!correct && notebookId ? <NotebookNote id={notebookId} /> : null}
    </div>
  );
}

/** "This question is now in your Error Notebook": an optional sentence to remember the rule. */
export function NotebookNote({ id }: { id: number }) {
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);
  const save = async () => { try { await patch(`/me/errors/${id}`, { note }); setSaved(true); toast(t('Saved in your notebook')); } catch (e: any) { toast(e.message); } };
  return (
    <div className="notebook-note">
      <p>{t('This question is now in your Error Notebook and in your review queue. It comes back in your spaced reviews.')}</p>
      <label htmlFor={`note-${id}`}>{t('The rule in your own words')} <span className="subtle">{t('(optional)')}</span></label>
      <textarea id={`note-${id}`} className="textarea" style={{ minHeight: 64 }} value={note} maxLength={1000} onChange={(e) => { setNote(e.target.value); setSaved(false); }} placeholder={t('For example: sources never use the target schema.')} />
      <button type="button" className="btn btn-secondary btn-sm" disabled={saved || !note.trim()} onClick={save}>{saved ? t('Saved') : t('Save in my notebook')}</button>
    </div>
  );
}
