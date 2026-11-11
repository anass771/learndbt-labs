import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, put } from '../lib/api';
import { toast } from '../lib/auth';
import { toastBadges, useLocale } from './Badge';
import { Icon } from './ui';

const Star = ({ size = 30 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.75 5.75 6.3.8-4.62 4.37 1.17 6.24L12 16.9l-5.6 3.06 1.17-6.24L2.95 9.35l6.3-.8z" /></svg>
);

const LABELS = { fr: ['Très déçu·e', 'Déçu·e', 'Correct', 'Bien', 'Excellent'], en: ['Very disappointed', 'Disappointed', 'Okay', 'Good', 'Excellent'] };

/** Star rating: a radio group, so it works with the keyboard (arrows) and screen readers. */
export function StarRating({ value, onChange, size }: { value: number; onChange: (n: number) => void; size?: number }) {
  const lc = useLocale(); const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="row wrap" style={{ gap: 12 }}>
      <fieldset className="stars" onMouseLeave={() => setHover(0)}>
        <legend className="sr-only">{lc === 'fr' ? 'Note de la formation, de 1 à 5 étoiles' : 'Rating of the training, from 1 to 5 stars'}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n}>
            <input type="radio" id={`${name}-${n}`} name={name} value={n} checked={value === n} onChange={() => onChange(n)} />
            <label htmlFor={`${name}-${n}`} className={n <= shown ? 'on' : ''} onMouseEnter={() => setHover(n)} title={LABELS[lc][n - 1]}>
              <Star size={size} /><span className="sr-only">{n} — {LABELS[lc][n - 1]}</span>
            </label>
          </span>
        ))}
      </fieldset>
      {shown > 0 && <span className="muted" aria-hidden="true" style={{ fontWeight: 600 }}>{LABELS[lc][shown - 1]}</span>}
    </div>
  );
}

/** Feedback on the whole training: rating + comment. Opens at 80% of the plan; can be edited later. */
export function FeedbackForm({ compact }: { compact?: boolean }) {
  const lc = useLocale(); const fr = lc === 'fr';
  const [state, setState] = useState<any>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/me/feedback').then((s) => { setState(s); setRating(s.feedback?.rating ?? 0); setComment(s.feedback?.comment ?? ''); }).catch(() => setState(false)); }, []);
  if (!state) return null;

  if (!state.eligible) {
    return (
      <section className="card">
        <div className="card-head"><h2 className="title-md">{fr ? 'Votre avis sur la formation' : 'Your feedback on the training'}</h2><Icon name="lock" size={16} /></div>
        <p className="muted" style={{ margin: 0 }}>{fr ? `Cette section s’ouvre quand ${state.threshold} % de votre parcours est terminé (vous en êtes à ${state.pct} %).` : `This section opens when ${state.threshold}% of your learning plan is done (you are at ${state.pct}%).`}</p>
      </section>
    );
  }
  const done = state.feedback && !editing;
  const save = async () => {
    if (!rating) { toast(fr ? 'Choisissez une note de 1 à 5 étoiles' : 'Choose a rating from 1 to 5 stars'); return; }
    setBusy(true);
    try {
      const r = await put('/me/feedback', { rating, comment });
      setState({ ...state, ...r }); setEditing(false);
      toast(fr ? 'Merci pour votre retour !' : 'Thank you for your feedback!');
      toastBadges(r.achievements, lc);
    } catch (e: any) { toast(e.message); } finally { setBusy(false); }
  };
  return (
    <section className="card feedback-card" aria-labelledby="feedback-title">
      <div className="card-head">
        <h2 id="feedback-title" className="title-md">{fr ? 'Votre retour d’expérience' : 'Your feedback'}</h2>
        {done && <span className="badge success"><Icon name="check" size={12} /> {fr ? 'Envoyé' : 'Sent'}</span>}
      </div>
      {done ? (
        <div className="stack">
          <StarRating value={state.feedback.rating} onChange={(n) => { setRating(n); setEditing(true); }} size={compact ? 22 : 26} />
          {state.feedback.comment && <blockquote className="muted" style={{ margin: 0, fontStyle: 'italic' }}>“{state.feedback.comment}”</blockquote>}
          <div><button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>{fr ? 'Modifier mon avis' : 'Edit my feedback'}</button></div>
        </div>
      ) : (
        <div className="stack">
          <p className="muted" style={{ margin: 0 }}>{fr ? `Vous arrivez au bout du parcours « ${state.plan} ». Qu’avez-vous pensé de la formation ? Votre avis nous aide à l’améliorer.` : `You are reaching the end of the “${state.plan}” plan. What did you think of the training? Your feedback helps us improve it.`}</p>
          <StarRating value={rating} onChange={setRating} size={compact ? 26 : 32} />
          <div className="field">
            <label htmlFor="feedback-comment">{fr ? 'Votre commentaire (facultatif)' : 'Your comment (optional)'}</label>
            <textarea id="feedback-comment" className="textarea" value={comment} maxLength={state.max_comment ?? 3000} onChange={(e) => setComment(e.target.value)}
              placeholder={fr ? 'Ce qui vous a plu, ce qui pourrait être amélioré, les labs les plus utiles…' : 'What you liked, what could be better, the most useful labs…'} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary" disabled={busy || !rating} onClick={save}>{busy ? '…' : fr ? 'Envoyer mon avis' : 'Send my feedback'}</button>
            {editing && <button className="btn btn-ghost" onClick={() => { setEditing(false); setRating(state.feedback.rating); setComment(state.feedback.comment); }}>{fr ? 'Annuler' : 'Cancel'}</button>}
          </div>
        </div>
      )}
      {compact && <div style={{ marginTop: 10 }}><Link to="/app/badges" className="hint">{fr ? 'Voir mes badges →' : 'See my badges →'}</Link></div>}
    </section>
  );
}

export default function FeedbackPage() {
  const lc = useLocale();
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="stack" style={{ gap: 6, marginBottom: 24 }}>
        <span className="eyebrow">{lc === 'fr' ? 'Fin de formation' : 'End of training'}</span>
        <h1 className="title-xl">{lc === 'fr' ? 'Votre avis compte.' : 'Your opinion matters.'}</h1>
      </div>
      <FeedbackForm />
    </div>
  );
}
