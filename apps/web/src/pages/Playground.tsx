import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, post } from '../lib/api';
import { useApi } from '../lib/hooks';
import { useCrumbs } from '../components/Shell';
import { ErrorBox, Icon, Loading } from '../components/ui';

interface Node { id: string; name: string; type: string; path: string; parents: string[] }
interface Graph { tag: string; state_dir: string | null; nodes: Node[] }
interface LsResult { command: string; ids: string[]; messages: { level: string; text: string }[]; error: string | null }
interface Challenge {
  id: string; project: string; title: string; prompt: string; start: string | null; fixed: string | null; hints: string[];
  require: string | null; solved: boolean; attempts: number; selection: string | null; answer?: string; explain?: string;
}
interface Check { ok: boolean; message: string; missing: string[]; extra: string[]; result: LsResult; answer?: string; explain?: string }

const DRAWN = new Set(['source', 'seed', 'model', 'snapshot', 'exposure', 'analysis', 'semantic_model', 'metric', 'saved_query']);
const W = 196, H = 30, GX = 58, GY = 10, PAD = 12;

/** Columns by depth (longest path from a root), rows ordered by the average row of the parents. */
function layout(nodes: Node[]) {
  const drawn = nodes.filter((n) => DRAWN.has(n.type));
  const byId = new Map(drawn.map((n) => [n.id, n]));
  const depth = new Map<string, number>();
  const visit = (n: Node, seen = new Set<string>()): number => {
    if (depth.has(n.id)) return depth.get(n.id)!;
    if (seen.has(n.id)) return 0;
    seen.add(n.id);
    const ps = n.parents.map((p) => byId.get(p)).filter(Boolean) as Node[];
    const d = ps.length ? Math.max(...ps.map((p) => visit(p, seen))) + 1 : 0;
    depth.set(n.id, d);
    return d;
  };
  drawn.forEach((n) => visit(n));
  const cols: Node[][] = [];
  for (const n of drawn) (cols[depth.get(n.id)!] ??= []).push(n);
  const row = new Map<string, number>();
  cols.forEach((col, c) => {
    if (c === 0) col.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
    else {
      const key = (n: Node) => { const rs = n.parents.map((p) => row.get(p)).filter((x) => x !== undefined) as number[]; return rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0; };
      col.sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
    }
    col.forEach((n, i) => row.set(n.id, i));
  });
  const rows = Math.max(1, ...cols.map((c) => c?.length ?? 0));
  const pos = new Map<string, { x: number; y: number }>();
  cols.forEach((col, c) => {
    const offset = ((rows - col.length) * (H + GY)) / 2;
    col.forEach((n, i) => pos.set(n.id, { x: PAD + c * (W + GX), y: PAD + offset + i * (H + GY) }));
  });
  return { drawn, pos, width: PAD * 2 + cols.length * (W + GX) - GX, height: PAD * 2 + rows * (H + GY) - GY };
}

const short = (n: Node) => {
  const v = n.id.match(/\.(v\d+)$/);
  const label = n.type === 'source' ? `source:${n.id.split('.').slice(-2).join('.')}` : `${n.name}${v ? `.${v[1]}` : ''}`;
  return label.length > 27 ? label.slice(0, 26) + '…' : label;
};

function Dag({ graph, selected }: { graph: Graph; selected: Set<string> }) {
  const { drawn, pos, width, height } = useMemo(() => layout(graph.nodes), [graph]);
  return (
    <div className="pg-dag" role="img" aria-label={`DAG of the project: ${drawn.length} nodes, ${drawn.filter((n) => selected.has(n.id)).length} selected`}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: Math.round(width * 0.9), height: 'auto' }}>
        {drawn.flatMap((n) => n.parents.filter((p) => pos.has(p)).map((p) => {
          const a = pos.get(p)!, b = pos.get(n.id)!;
          const on = selected.has(p) && selected.has(n.id);
          return <path key={`${p}>${n.id}`} className={on ? 'on' : ''} d={`M${a.x + W} ${a.y + H / 2} C ${a.x + W + GX / 2} ${a.y + H / 2}, ${b.x - GX / 2} ${b.y + H / 2}, ${b.x} ${b.y + H / 2}`} />;
        }))}
        {drawn.map((n) => {
          const p = pos.get(n.id)!;
          return (
            <g key={n.id} className={`pg-node ${n.type} ${selected.has(n.id) ? 'sel' : ''}`} transform={`translate(${p.x},${p.y})`}>
              <title>{`${n.id}${n.path ? `\n${n.path}` : ''}`}</title>
              <rect width={W} height={H} rx={9} />
              <text x={10} y={19}>{short(n)}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Selection playground: real `dbt ls` on the book's reference project, with the Chapter 16 challenges. */
export default function Playground() {
  useCrumbs([{ label: 'Selection playground' }]);
  const { data, error, reload } = useApi<{ projects: { tag: string; title: string; lesson: string | null; state_dir: string | null }[]; challenges: Challenge[] }>('/playground');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [select, setSelect] = useState('');
  const [exclude, setExclude] = useState('');
  const [graph, setGraph] = useState<Graph | null>(null);
  const [graphErr, setGraphErr] = useState<string | null>(null);
  const [ls, setLs] = useState<LsResult | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState<'' | 'run' | 'check'>('');
  const [hints, setHints] = useState(0);

  const challenges = data?.challenges ?? [];
  const current = challenges.find((c) => c.id === currentId) ?? challenges.find((c) => !c.solved) ?? challenges[0];
  const tag = current?.project ?? 'ch16';
  const project = data?.projects.find((p) => p.tag === tag);

  useEffect(() => {
    if (!current) return;
    setSelect((current.solved ? current.selection : current.start) ?? '');
    setExclude(''); setCheck(null); setLs(null); setHints(0);
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!data) return;
    setGraph(null); setGraphErr(null);
    api<Graph>(`/playground/${tag}/graph`).then(setGraph).catch((e) => setGraphErr(e.message));
  }, [tag, !!data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data || !current) return <Loading />;

  const selection = `${select.trim()}${exclude.trim() ? ` --exclude ${exclude.trim()}` : ''}`;
  const full = `${selection}${current.fixed ? ` ${current.fixed}` : ''}`;
  const names = new Map((graph?.nodes ?? []).map((n) => [n.id, n]));
  const shown = check?.result ?? ls;
  const selected = new Set(shown?.ids ?? []);
  const solved = challenges.filter((c) => c.solved).length;

  const run = async () => {
    if (!select.trim() && !exclude.trim()) return;
    setBusy('run'); setCheck(null);
    try { setLs(await post<LsResult>(`/playground/${tag}/ls`, { selection: full })); } catch (e: any) { setLs({ command: `dbt ls ${full}`, ids: [], messages: [], error: e.message }); }
    setBusy('');
  };
  const verify = async () => {
    if (!selection.trim()) return;
    setBusy('check');
    try {
      const r = await post<Check>(`/playground/challenges/${current.id}/check`, { selection });
      setCheck(r); setLs(null);
      if (r.ok) { setCurrentId(current.id); reload(); }   // stay on the solved challenge to read the explanation
    } catch (e: any) { setCheck({ ok: false, message: e.message, missing: [], extra: [], result: { command: '', ids: [], messages: [], error: null } }); }
    setBusy('');
  };

  return (
    <div className="page pg">
      <header>
        <div className="eyebrow">Chapter 16 · Commands and node selection</div>
        <h1 className="title-xl">Selection playground</h1>
        <p className="lede" style={{ margin: '6px 0 0' }}>Real <code>dbt ls</code> on the book's project ({project?.title.toLowerCase()}), in your workspace. Nothing is built: dbt only reads the project.</p>
      </header>
      <div className="pg-grid">
        <div className="pg-main">
          <form className="card pg-cmd" onSubmit={(e) => { e.preventDefault(); run(); }}>
            <span className="mono hint">dbt ls --select</span>
            <input className="input mono pg-select" value={select} onChange={(e) => setSelect(e.target.value)} placeholder="+fct_orders" aria-label="Selection (what follows dbt ls --select)" spellCheck={false} autoCapitalize="off" autoComplete="off" />
            <span className="mono hint">--exclude</span>
            <input className="input mono pg-exclude" value={exclude} onChange={(e) => setExclude(e.target.value)} placeholder="(optional)" aria-label="Exclude (optional)" spellCheck={false} autoCapitalize="off" autoComplete="off" />
            {current.fixed && <span className="badge outline mono" title="Added to every command of this challenge">{current.fixed}</span>}
            <button type="submit" className="btn btn-secondary" disabled={!!busy || !graph}><Icon name="play" size={16} /> {busy === 'run' ? 'Running…' : 'Run'}</button>
          </form>
          <section className="card pg-graph" aria-label="The DAG">
            {graphErr ? <p className="text-error" role="alert">{graphErr}</p>
              : !graph ? <p className="hint row" style={{ gap: 8 }}><span className="spinner" aria-hidden="true" /> Preparing the reference project in your workspace (the first time takes a few seconds)…</p>
                : <Dag graph={graph} selected={selected} />}
            <div className="pg-legend hint">
              <span><i className="sw sel" /> selected{shown ? ` (${[...selected].filter((id) => DRAWN.has(names.get(id)?.type ?? '')).length} in the DAG, ${shown.ids.length} in all)` : ''}</span>
              <span><i className="sw src" /> source / seed</span><span><i className="sw" /> model</span>
              {graph?.state_dir && <span>State folder: <code>{graph.state_dir}</code></span>}
            </div>
          </section>
          {shown && (
            <pre className="pg-out" aria-live="polite">
              <span className="dim">$ {shown.command || `dbt ls ${full}`}</span>{'\n'}
              {shown.messages.map((m, i) => <span key={i} className={m.level === 'error' ? 'err' : 'warn'}>{m.level === 'error' ? 'Error' : 'Warning'}: {m.text}{'\n'}</span>)}
              {shown.ids.map((id) => { const n = names.get(id); return <span key={id}>{n ? (n.type === 'model' ? n.name : id.replace(/^(model|seed|snapshot|test|source|exposure|unit_test|analysis)\.[^.]+\./, '$1:')) : id}{'\n'}</span>; })}
              {!shown.ids.length && !shown.error && <span className="dim">(no node selected)</span>}
            </pre>
          )}
        </div>

        <aside className="card pg-side" aria-label="Challenges">
          <div className="row between"><b style={{ fontSize: 16 }}>Challenges · {solved} of {challenges.length}</b></div>
          <p className="hint" style={{ margin: '2px 0 8px' }}>Any correct selection is accepted: dbt compares your nodes with the expected ones.</p>
          <ol className="pg-list">
            {challenges.map((c) => {
              const on = c.id === current.id;
              return (
                <li key={c.id} className={`${on ? 'on' : ''} ${c.solved ? 'solved' : ''}`}>
                  <button type="button" className="pg-item" onClick={() => setCurrentId(c.id)} aria-current={on ? 'step' : undefined}>
                    <span className="pg-mark" aria-hidden="true">{c.solved ? <Icon name="ok" size={18} /> : <Icon name={on ? 'next' : 'dot'} size={on ? 18 : 10} />}</span>
                    <span className="grow"><b>{c.title}</b>{c.solved && c.answer && <small className="mono">{c.answer}</small>}</span>
                    <span className="hint">{c.project.replace('ch', 'Ch. ')}</span>
                  </button>
                  {on && (
                    <div className="pg-detail">
                      <p>{c.prompt}</p>
                      {c.start && <p className="hint">Starts from the broken selection <code>{c.start}</code>.</p>}
                      {c.require && <p className="hint">Rule: {c.require}</p>}
                      {c.hints.slice(0, hints).map((h, i) => <p key={i} className="pg-hint"><Icon name="bulb" size={14} /> {h}</p>)}
                      <div className="row wrap" style={{ gap: 6 }}>
                        {hints < c.hints.length && <button type="button" className="btn btn-neutral btn-sm" onClick={() => setHints(hints + 1)}>Hint {hints + 1} of {c.hints.length}</button>}
                        <button type="button" className="btn btn-primary btn-sm" disabled={!!busy || !select.trim() || !graph} onClick={verify}>{busy === 'check' ? 'Checking…' : 'Check my selection'}</button>
                      </div>
                      {check && (
                        <div className={`pg-result ${check.ok ? 'ok' : 'ko'}`} role="status">
                          <b>{check.message}</b>
                          {check.missing.length > 0 && <small>Missing: {check.missing.map((id) => names.get(id)?.name ?? id).join(', ')}</small>}
                          {check.extra.length > 0 && <small>Too many: {check.extra.map((id) => names.get(id)?.name ?? id).join(', ')}</small>}
                          {check.ok && check.explain && <small>{check.explain}</small>}
                        </div>
                      )}
                      {!check && c.solved && c.explain && <div className="pg-result ok"><small>{c.explain}</small></div>}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {project?.lesson && <Link className="hint" to={`/app/lessons/${project.lesson}`}>Read Chapter 16 on node selection</Link>}
        </aside>
      </div>
    </div>
  );
}
