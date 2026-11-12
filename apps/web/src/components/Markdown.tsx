import { Marked, type Tokens } from 'marked';
import { useMemo } from 'react';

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

/** Callouts: `> [!TYPE]` or `> [!TYPE|Custom title]` (the book's pedagogical boxes). */
const CALLOUTS: Record<string, { cls: string; title: string; icon: string }> = {
  NOTE: { cls: 'note', title: 'Note', icon: 'ℹ︎' }, TIP: { cls: 'tip', title: 'Tip', icon: '💡' },
  WARNING: { cls: 'warning', title: 'Common mistake', icon: '⚠︎' }, EXAM: { cls: 'exam', title: 'Certification focus', icon: '🎓' },
  WHY: { cls: 'why', title: 'Why this matters', icon: '💡' }, IDEA: { cls: 'idea', title: 'The idea in 3 sentences', icon: '🔑' },
  LAB: { cls: 'lab', title: 'Hands-on lab', icon: '🧪' }, TRAP: { cls: 'trap', title: 'Exam trap', icon: '⚠︎' },
  DEEP: { cls: 'deep', title: 'Going deeper (optional)', icon: '🔍' }, ANALOGY: { cls: 'analogy', title: 'Analogy', icon: '👥' },
  OBJECTIVES: { cls: 'objectives', title: 'Exam objectives covered in this chapter', icon: '🎓' },
  DBT: { cls: 'dbt', title: 'Where you will meet this in dbt', icon: '🔗' }, SUMMARY: { cls: 'summary', title: 'Chapter summary', icon: '📋' },
  EXAMPLE: { cls: 'example', title: 'Example', icon: '❓' },
};
const CALLOUT_RE = /^\s*\[!([A-Z]+)(?:\|([^\]\n]*))?\]\s*/;

const md = new Marked({ gfm: true, breaks: false });
md.use({
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag) { return esc(token.text); },
    code(token: Tokens.Code) {
      const lang = (token.lang ?? '').trim().toLowerCase();
      return `<pre tabindex="0"${lang && lang !== 'text' ? ` data-lang="${esc(lang)}"` : ''}><code>${lang === 'text' ? esc(token.text) : highlight(token.text, lang)}</code></pre>`;
    },
    image(token: Tokens.Image) {
      // Book diagrams (served from /book/figs) are shown inline; other images stay plain images.
      const src = token.href ?? '';
      if (!/^\/(book\/figs\/[\w.-]+\.svg|[\w./-]+\.(png|svg|jpe?g|gif|webp))$/.test(src)) return esc(token.text ?? '');
      return `<figure class="figure"><img src="${esc(src)}" alt="${esc(token.text || 'Diagram')}" loading="lazy" decoding="async"></figure>`;
    },
    blockquote(token: Tokens.Blockquote) {
      const m = token.text.match(CALLOUT_RE);
      const c = m && CALLOUTS[m[1]];
      if (!m || !c) return `<blockquote>${this.parser.parse(token.tokens)}</blockquote>`;
      const title = m[2] ? md.parseInline(m[2]) as string : esc(c.title);
      const body = md.parse(token.text.replace(CALLOUT_RE, '')) as string;
      return `<div class="callout ${c.cls}"><div class="callout-title"><span aria-hidden="true">${c.icon}</span><span>${title}</span></div>${body}</div>`;
    },
  },
});

/** Inline-only markdown (quiz options, short labels): code spans, emphasis, links. */
export function InlineMarkdown({ source }: { source: string }) {
  const html = useMemo(() => md.parseInline(source ?? '') as string, [source]);
  return <span className="md-inline" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Markdown({ source, className = 'prose' }: { source: string; className?: string }) {
  const html = useMemo(() => md.parse(source ?? '') as string, [source]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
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
