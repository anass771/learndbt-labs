import { Marked, type Tokens } from 'marked';
import { buildMatcher, markTerms, useTerms } from '../lib/terms';
import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { getLocale, t } from '../i18n';
import { EN_FIGS } from '../lib/bootcampFigsEn';
// The SQL runner (and DuckDB-WASM) is loaded only on pages that have runnable SQL.
const SqlCell = lazy(() => import('./SqlRunner').then((m) => ({ default: m.SqlCell })));

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SQL_KW = /\b(select|from|where|join|left|right|inner|outer|full|cross|on|using|group|by|order|having|with|as|and|or|not|in|is|null|case|when|then|else|end|distinct|count|sum|min|max|avg|over|partition|row_number|limit|union|all|except|insert|into|values|update|set|create|table|view|or replace|coalesce|cast|interval|asc|desc|true|false|lower|round|date)\b/gi;

/** Tiny, dependency-free highlighter for SQL + Jinja, YAML, bash and Python blocks. */
export function highlight(code: string, lang: string) {
  let html = esc(code);
  const stash: string[] = [];
  const keep = (cls: string) => (m: string) => { stash.push(`<span class="${cls}">${m}</span>`); return `\u0000${stash.length - 1}\u0000`; };
  html = html.replace(/(\{\{.*?\}\}|\{%.*?%\}|\{#.*?#\})/g, keep('tok-j'));
  if (['sql', 'jinja', ''].includes(lang)) {
    html = html.replace(/(--[^\n]*)/g, keep('tok-c')).replace(/('[^'\n]*')/g, keep('tok-s')).replace(SQL_KW, keep('tok-k')).replace(/(?<![\u0000\w.])(\d+(\.\d+)?)(?![\u0000\w])/g, keep('tok-n'));
  } else if (lang === 'yaml' || lang === 'yml') {
    html = html.replace(/(#[^\n]*)/g, keep('tok-c')).replace(/("[^"\n]*"|'[^'\n]*')/g, keep('tok-s')).replace(/^(\s*-?\s*)([\w.+-]+)(:)/gm, (_m, a, k, c) => `${a}${keep('tok-key')(k)}${c}`);
  } else if (lang === 'bash' || lang === 'sh') {
    html = html.replace(/(#[^\n]*)/g, keep('tok-c')).replace(/("[^"\n]*"|'[^'\n]*')/g, keep('tok-s')).replace(/^(\s*)(dbt|git|cd|ls|mkdir|mv|cp|rm|cat|grep|echo|pip|python3?|sql|export|touch|head|wc|source)\b/gm, (_m, a, k) => `${a}${keep('tok-f')(k)}`).replace(/(\s)(--?[\w-]+)/g, (_m, a, f) => `${a}${keep('tok-k')(f)}`);
  } else if (lang === 'python') {
    html = html.replace(/(#[^\n]*)/g, keep('tok-c')).replace(/("[^"\n]*"|'[^'\n]*')/g, keep('tok-s')).replace(/\b(def|return|import|from|if|else|lambda|for|in|as)\b/g, keep('tok-k'));
  }
  // Placeholders can be nested (a Jinja tag inside a string): restore until none remain.
  for (let i = 0; i < 4 && html.includes('\u0000'); i++) html = html.replace(/\u0000(\d+)\u0000/g, (_m, n) => stash[Number(n)]);
  return html;
}

/** Callouts: `> [!TYPE]` or `> [!TYPE|Custom title]` (the book's pedagogical boxes), shown as iOS-style cards
 * with a line icon in a coloured tile. */
const ICON: Record<string, string> = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M15 8l2 2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3"/>',
  alert: '<path d="M12 3 2 20h20zM12 10v4M12 17v.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17v.5"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>',
};
const CALLOUTS: Record<string, { cls: string; title: string; icon: string; color: string }> = {
  NOTE: { cls: 'note', title: t('Note'), icon: 'info', color: '#0a84ff' },
  TIP: { cls: 'tip', title: t('Tip'), icon: 'info', color: '#32ade6' },
  WARNING: { cls: 'warning', title: t('Common mistake'), icon: 'alert', color: '#ff9f0a' },
  EXAM: { cls: 'exam', title: t('Certification focus'), icon: 'cap', color: '#ff694a' },
  WHY: { cls: 'why', title: t('Why this matters'), icon: 'bulb', color: '#0a84ff' },
  IDEA: { cls: 'idea', title: t('The idea in 3 sentences'), icon: 'key', color: '#ff9f0a' },
  LAB: { cls: 'lab', title: t('Hands-on lab'), icon: 'flask', color: '#30a14e' },
  TRAP: { cls: 'trap', title: t('Exam trap'), icon: 'alert', color: '#ff453a' },
  DEEP: { cls: 'deep', title: t('Going deeper (optional)'), icon: 'search', color: '#8e8e93' },
  ANALOGY: { cls: 'analogy', title: t('Analogy'), icon: 'users', color: '#bf5af2' },
  OBJECTIVES: { cls: 'objectives', title: t('Exam objectives covered in this chapter'), icon: 'target', color: '#5e5ce6' },
  DBT: { cls: 'dbt', title: t('Where you will meet this in dbt'), icon: 'link', color: '#ff694a' },
  SUMMARY: { cls: 'summary', title: t('Chapter summary'), icon: 'list', color: '#ff694a' },
  EXAMPLE: { cls: 'example', title: t('Example'), icon: 'help', color: '#8e8e93' },
};
const calloutIcon = (c: { icon: string; color: string }) =>
  `<span class="callout-icon" style="background:${c.color}" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[c.icon]}</svg></span>`;
const CALLOUT_RE = /^\s*\[!([A-Z]+)(?:\|([^\]\n]*))?\]\s*/;

const md = new Marked({ gfm: true, breaks: false });
md.use({
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag) { return esc(token.text); },
    code(token: Tokens.Code) {
      const info = (token.lang ?? '').trim().toLowerCase().split(/\s+/);
      const lang = info[0];
      // ```sql run: an example checked at build time to run on the practice database (SQL Bootcamp).
      return `<pre tabindex="0"${lang && lang !== 'text' ? ` data-lang="${esc(lang)}"` : ''}${info.includes('run') ? ' data-run="1"' : ''}><code>${lang === 'text' ? esc(token.text) : highlight(token.text, lang)}</code></pre>`;
    },
    image(token: Tokens.Image) {
      // Book diagrams (served from /book/figs) are shown inline; other images stay plain images.
      let src = token.href ?? '';
      // SQL Bootcamp diagrams are drawn in French; the English course shows the English redraw when there is one.
      const fig = src.match(/^\/bootcamp\/figs\/([\w-]+)\.png$/);
      if (fig && getLocale() === 'en' && EN_FIGS.has(fig[1])) src = `/bootcamp/figs/en/${fig[1]}.png`;
      if (!/^\/(book\/figs\/[\w.-]+\.svg|[\w./-]+\.(png|svg|jpe?g|gif|webp))$/.test(src)) return esc(token.text ?? '');
      return `<figure class="figure"><img src="${esc(src)}" alt="${esc(token.text || 'Diagram')}" loading="lazy" decoding="async"></figure>`;
    },
    blockquote(token: Tokens.Blockquote) {
      const m = token.text.match(CALLOUT_RE);
      const c = m && CALLOUTS[m[1]];
      if (!m || !c) return `<blockquote>${this.parser.parse(token.tokens)}</blockquote>`;
      const title = m[2] ? md.parseInline(m[2]) as string : esc(c.title);
      const body = md.parse(token.text.replace(CALLOUT_RE, '')) as string;
      return `<div class="callout ${c.cls}"><div class="callout-title">${calloutIcon(c)}<span>${title}</span></div>${body}</div>`;
    },
  },
});

/** Inline-only markdown (quiz options, short labels): code spans, emphasis, links. */
export function InlineMarkdown({ source }: { source: string }) {
  const html = useMemo(() => md.parseInline(source ?? '') as string, [source]);
  return <span className="md-inline" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** SQL examples that read the book's practice database can be run in the page (DuckDB in the browser). */
const PRACTICE_SQL = /\b(jaffle_shop|stripe|sandbox|scratch)\.\w/i;
const runnableSql = (code: string) => PRACTICE_SQL.test(code) && !/\{\{|\{%|\bref\(|\bsource\(/.test(code) && !/^\s*(\$|duckdb\b|\.\w)/m.test(code);

export function Markdown({ source, className = 'prose', runnable = false, terms = true }: { source: string; className?: string; runnable?: boolean; terms?: boolean }) {
  const html = useMemo(() => md.parse(source ?? '') as string, [source]);
  const ref = useRef<HTMLDivElement>(null);
  const glossary = useTerms();
  const matcher = useMemo(() => (terms && glossary ? buildMatcher(glossary) : null), [terms, glossary]);
  // The technical terms of the glossary are underlined: a card with their definition opens on the pointer (TermCard).
  useEffect(() => { if (matcher && ref.current) markTerms(ref.current, matcher); }, [html, matcher]);
  useEffect(() => {
    if (!runnable || !ref.current) return;
    const roots: Root[] = [];
    // Each example becomes one block (query + live result) when it comes into view; the book's text result that
    // follows it ("Result" + a text block) is the same table, so it is removed.
    const mount = (pre: HTMLPreElement) => {
      const code = pre.querySelector('code')?.textContent ?? '';
      const marked = pre.dataset.run === '1';   // the result table of the course follows it: run on demand
      const label = pre.nextElementSibling;
      const out = label?.nextElementSibling;
      if (!marked && label?.tagName === 'P' && /^\s*Result\s*$/.test(label.textContent ?? '') && out?.tagName === 'PRE' && !out.getAttribute('data-lang')) { label.remove(); out.remove(); }
      const host = document.createElement('div');
      host.className = 'md-island';   // rendered by React: the highlighter leaves it alone
      pre.replaceWith(host);
      const root = createRoot(host);
      roots.push(root);
      root.render(<Suspense fallback={<div className="sql-meta">{t('Loading the SQL runner…')}</div>}><SqlCell initial={code.replace(/;\s*$/, '')} auto={!marked} /></Suspense>);
    };
    const pres = Array.from(ref.current.querySelectorAll<HTMLPreElement>('pre[data-lang="sql"]')).filter((pre) => pre.dataset.run === '1' || runnableSql(pre.querySelector('code')?.textContent ?? ''));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); mount(e.target as HTMLPreElement); }
    }, { rootMargin: '300px 0px' });
    pres.forEach((p) => io.observe(p));
    return () => { io.disconnect(); const rs = roots.splice(0); setTimeout(() => rs.forEach((r) => r.unmount()), 0); };
  }, [html, runnable]);
  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function CodeBlock({ code, lang = 'sql' }: { code: string; lang?: string }) {
  return <div className="prose" style={{ maxWidth: 'none' }}><pre data-lang={lang}><code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} /></pre></div>;
}

/**
 * Markdown written by users (discussions): code blocks with highlighting, inline code, lists, quotes,
 * links (http/https/mailto only, opened in a new tab) and `:::spoiler … :::` blocks rendered collapsed.
 * Raw HTML is always escaped; images are shown as links; headings are flattened to bold text.
 */
const safeUrl = (href: string | null | undefined) => (href && /^(https?:\/\/|mailto:)/i.test(href.trim()) ? href.trim() : null);
const userMd = new Marked({ gfm: true, breaks: true });
userMd.use({
  extensions: [{
    name: 'spoiler',
    level: 'block',
    start(src: string) { const i = src.search(/^:::spoiler/m); return i < 0 ? undefined : i; },
    tokenizer(src: string) {
      const m = /^:::spoiler[^\n]*\n([\s\S]*?)\n?:::[ \t]*(?:\n|$)/.exec(src);
      if (!m) return undefined;
      const token = { type: 'spoiler', raw: m[0], tokens: [] as any[] };
      this.lexer.blockTokens(m[1], token.tokens);
      return token;
    },
    renderer(token: any) {
      return `<details class="spoiler"><summary>Spoiler — click to reveal</summary><div class="spoiler-body">${this.parser.parse(token.tokens)}</div></details>`;
    },
  }],
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag) { return esc(token.text); },
    code(token: Tokens.Code) {
      const lang = (token.lang ?? '').trim().toLowerCase().replace(/[^\w-]/g, '');
      return `<pre tabindex="0"${lang && lang !== 'text' ? ` data-lang="${esc(lang)}"` : ''}><code>${lang === 'text' ? esc(token.text) : highlight(token.text, lang)}</code></pre>`;
    },
    heading(token: Tokens.Heading) { return `<p><strong>${this.parser.parseInline(token.tokens)}</strong></p>`; },
    link(token: Tokens.Link) {
      const href = safeUrl(token.href);
      const text = this.parser.parseInline(token.tokens);
      return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow ugc">${text}</a>` : text;
    },
    image(token: Tokens.Image) {
      // Images uploaded to the discussions are shown inline (click opens the full size); others stay links.
      if (/^\/api\/discussions\/images\/[a-f0-9]{32}$/.test(token.href ?? '')) {
        const alt = esc(token.text || 'image');
        return `<a href="${token.href}" target="_blank" rel="noopener" class="user-img-link"><img src="${token.href}" alt="${alt}" loading="lazy" decoding="async" class="user-img"></a>`;
      }
      const href = safeUrl(token.href);
      return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow ugc">${esc(token.text || href)}</a>` : esc(token.text);
    },
  },
});

export const renderUserMarkdown = (source: string) => userMd.parse(source ?? '') as string;

export function UserMarkdown({ source, className = 'prose user-content' }: { source: string; className?: string }) {
  const html = useMemo(() => renderUserMarkdown(source), [source]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
