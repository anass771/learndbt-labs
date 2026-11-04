import { Link } from 'react-router-dom';
import { useApi } from '../../lib/hooks';
import { Eyebrow, Loading, Progress } from '../../components/ui';
import { PublicLayout } from './PublicLayout';

export default function CertificationInfo() {
  const { data } = useApi<any>('/catalog');
  if (!data) return <PublicLayout><Loading /></PublicLayout>;
  return (
    <PublicLayout>
      <section className="public-section">
        <div className="grid g-main" style={{ alignItems: 'start' }}>
          <div className="stack-lg">
            <Eyebrow tone="primary">Certification</Eyebrow>
            <h1 className="title-xl">Prepare the dbt Analytics Engineer exam with a plan, not guesswork.</h1>
            <p className="lede">Every module, lab and question is mapped to the exam objectives. The Certification Center turns your activity into a readiness score per domain, with timed mock exams in practice or exam mode.</p>
            <div className="row"><Link to="/register" className="btn btn-primary btn-lg">Start the Certification plan</Link></div>
          </div>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 12 }}>Readiness statuses</div>
            {[['Not Ready', 15], ['Developing', 45], ['Almost Ready', 70], ['Ready for Certification', 88]].map(([l, v]) => (
              <div key={l as string} style={{ marginBottom: 12 }}><div className="row between" style={{ fontSize: 14, fontWeight: 600 }}><span>{l}</span><span className="muted num">{v}%</span></div><Progress value={v as number} tone={(v as number) >= 80 ? 'success' : undefined} /></div>
            ))}
          </div>
        </div>
      </section>
      <section className="public-section">
        <h2 className="title-lg" style={{ marginBottom: 20 }}>Exam domains & objectives</h2>
        <div className="grid g-2">
          {data.certification.map((d: any) => (
            <div className="card" key={d.id}>
              <div className="row between"><span className="phase-num">DOMAIN {d.code}</span><span className="badge">{d.weight}% of the exam</span></div>
              <h3 className="title-md" style={{ margin: '8px 0 12px' }}>{d.name}</h3>
              <ul className="check-list">{d.objectives.map((o: any) => <li key={o.id}><span className="mark-idle mono" style={{ fontSize: 12 }}>{o.id}</span>{o.text}</li>)}</ul>
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 16 }}>Objectives follow the structure of the official study guide (version {data.certification[0]?.guide_version}). They are editable by administrators when dbt Labs updates the guide.</p>
      </section>
    </PublicLayout>
  );
}
