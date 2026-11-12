/** Search across the course (Ctrl + K): chapters, lessons, labs and questions. Small catalogue → in-memory index. */
import { Db, json } from '../db.js';

interface Doc { kind: 'module' | 'lesson' | 'lab' | 'question'; id: string; title: string; context: string; text: string; link: string }

let cache: { key: string; docs: Doc[] } | null = null;

/** Markdown → plain text for matching and snippets. */
const plain = (md: string) => md
  .replace(/```[\s\S]*?```/g, (c) => c.replace(/```\w*/g, ' '))
  .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/^>\s?\[![A-Z]+(\|[^\]]*)?\]/gm, ' ').replace(/[*_`>#|]/g, ' ').replace(/\s+/g, ' ').trim();

function index(db: Db): Doc[] {
  const key = String(db.get("SELECT value FROM app_meta WHERE key = 'content_hash'")?.value ?? '') + db.get('SELECT count(*) n, max(updated_at) u FROM lessons')!.u;
  if (cache?.key === key) return cache.docs;
  const modules = new Map(db.all('SELECT id, title, ord FROM modules').map((m) => [m.id, m]));
  const ch = (mid: string) => { const m = modules.get(mid); return m ? `Chapter ${m.ord} · ${m.title}` : ''; };
  const docs: Doc[] = [
    ...db.all('SELECT id, title, ord, summary FROM modules').map((m) => ({ kind: 'module' as const, id: m.id, title: `Chapter ${m.ord} — ${m.title}`, context: m.summary ?? '', text: m.summary ?? '', link: `/app/modules/${m.id}` })),
    ...db.all('SELECT id, module_id, title, body_md FROM lessons').map((l) => ({ kind: 'lesson' as const, id: l.id, title: l.title, context: ch(l.module_id), text: plain(l.body_md), link: `/app/lessons/${l.id}` })),
    ...db.all('SELECT id, module_id, title, data FROM labs').map((l) => {
      const d = json.parse<any>(l.data, {});
      return { kind: 'lab' as const, id: l.id, title: l.title, context: `Lab · ${ch(l.module_id)}`, text: plain([d.context, d.objective, ...(d.steps ?? []).map((s: any) => `${s.title} ${s.instructions}`)].join(' ')), link: `/app/labs/${l.id}` };
    }),
    ...db.all(`SELECT q.id, q.prompt, q.quiz_id, z.module_id, z.kind FROM questions q JOIN quizzes z ON z.id = q.quiz_id`).map((q) => ({
      kind: 'question' as const, id: q.id, title: plain(q.prompt).slice(0, 160), context: q.module_id ? `Check yourself · ${ch(q.module_id)}` : `Mock exam · ${q.id.replace(/^mock-(\d)-q0?/, 'exam $1 · question ')}`,
      text: plain(q.prompt), link: q.module_id ? `/app/quiz/${q.quiz_id}` : '/app/mock-exams',
    })),
  ];
  cache = { key, docs };
  return docs;
}

function snippet(text: string, terms: string[]) {
  const low = text.toLowerCase();
  const at = Math.min(...terms.map((t) => low.indexOf(t)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return text.slice(0, 140);
  const start = Math.max(0, at - 60);
  return `${start > 0 ? '…' : ''}${text.slice(start, start + 170).trim()}${start + 170 < text.length ? '…' : ''}`;
}

const LIMIT: Record<Doc['kind'], number> = { module: 3, lesson: 7, lab: 4, question: 5 };

export function search(db: Db, q: string) {
  const terms = q.toLowerCase().split(/\s+/).map((t) => t.trim()).filter((t) => t.length >= 2).slice(0, 6);
  if (!terms.length) return { terms, results: [] };
  const scored = index(db).map((d) => {
    const title = d.title.toLowerCase();
    const text = d.text.toLowerCase();
    if (!terms.every((t) => title.includes(t) || text.includes(t))) return null;
    let score = 0;
    for (const t of terms) {
      if (title.includes(t)) score += 20 + (new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(title) ? 10 : 0);
      score += Math.min(10, text.split(t).length - 1);
    }
    if (title.includes(terms.join(' '))) score += 30;
    return { ...d, score };
  }).filter(Boolean) as (Doc & { score: number })[];
  scored.sort((a, b) => b.score - a.score);
  const per: Record<string, number> = {};
  const results = scored.filter((d) => (per[d.kind] = (per[d.kind] ?? 0) + 1) <= LIMIT[d.kind])
    .map((d) => ({ kind: d.kind, id: d.id, title: d.title, context: d.context, snippet: d.kind === 'question' ? '' : snippet(d.text, terms), link: d.link }));
  return { terms, results };
}
