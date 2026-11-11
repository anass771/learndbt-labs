import { Link } from 'react-router-dom';
import { fmtDate } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { Empty, Loading, Metric, PageHead } from '../../components/ui';

const stars = (n: number) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

/** Learners' feedback on the whole training (opened at 80% of their plan). */
export default function AdminFeedback() {
  const { data, error } = useApi<any>('/admin/feedback');
  if (error) return <div className="page"><div className="alert error">{error.message}</div></div>;
  if (!data) return <Loading />;
  const { summary, feedback } = data;
  const max = Math.max(1, ...summary.distribution);
  return (
    <div className="page">
      <PageHead eyebrow="Feedback" title="What learners think of the training." lede="Learners rate the training and leave a comment when 80% of their learning plan is done. They can update it until the end." />
      {summary.count === 0 ? <div className="card"><Empty title="No feedback yet" icon="spark">Feedback appears here as learners reach the end of their plan.</Empty></div> : (
        <div className="grid g-main">
          <div className="stack">
            {feedback.map((f: any) => (
              <article key={f.user_id + f.updated_at} className="card tight">
                <div className="row between wrap" style={{ gap: 8 }}>
                  <span style={{ color: '#d99a00', fontSize: 18, letterSpacing: 2 }} aria-label={`${f.rating} out of 5`}>{stars(f.rating)}</span>
                  <span className="subtle" style={{ fontSize: 12 }}>{fmtDate(f.updated_at)}</span>
                </div>
                {f.comment ? <p style={{ margin: '8px 0', whiteSpace: 'pre-wrap' }}>{f.comment}</p> : <p className="muted" style={{ margin: '8px 0' }}>No comment.</p>}
                <div className="muted" style={{ fontSize: 13 }}><Link to={`/admin/learners/${f.user_id}`}>{f.name}</Link> · {f.plan ?? f.plan_id}{f.cohort ? ` · ${f.cohort}` : ''}</div>
              </article>
            ))}
          </div>
          <aside className="stack-lg">
            <section className="card">
              <Metric value={summary.average} unit="/ 5" label={`${summary.count} learner${summary.count > 1 ? 's' : ''}`} />
              <div className="rating-bars" style={{ marginTop: 16 }}>
                {[5, 4, 3, 2, 1].map((r) => (
                  <div key={r} style={{ display: 'contents' }}>
                    <span>{r} ★</span>
                    <span style={{ height: 8, borderRadius: 4, background: 'var(--bg-subtle)', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: `${(summary.distribution[r - 1] / max) * 100}%`, background: '#f5b301' }} /></span>
                    <span className="num muted">{summary.distribution[r - 1]}</span>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
