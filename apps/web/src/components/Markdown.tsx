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

const CALLOUTS: Record<string, { cls: string; title: string }> = {
  NOTE: { cls: 'note', title: 'Note' }, TIP: { cls: 'tip', title: 'Best practice' },
  WARNING: { cls: 'warning', title: 'Common mistake' }, EXAM: { cls: 'exam', title: 'Certification focus' },
};

const md = new Marked({ gfm: true, breaks: false });
md.use({
  renderer: {
    html(token: Tokens.HTML | Tokens.Tag) { return esc(token.text); },
    code(token: Tokens.Code) {
      const lang = (token.lang ?? '').trim().toLowerCase();
      return `<pre tabindex="0"${lang && lang !== 'text' ? ` data-lang="${esc(lang)}"` : ''}><code>${lang === 'text' ? esc(token.text) : highlight(token.text, lang)}</code></pre>`;
    },
    blockquote(token: Tokens.Blockquote) {
      const m = token.text.match(/^\s*\[!(NOTE|TIP|WARNING|EXAM)\]\s*/);
      const body = this.parser.parse(token.tokens);
      if (!m) return `<blockquote>${body}</blockquote>`;
      const c = CALLOUTS[m[1]];
      return `<div class="callout ${c.cls}"><div class="callout-title">${c.title}</div>${body.replace(/\[!(NOTE|TIP|WARNING|EXAM)\]\s*/, '')}</div>`;
    },
  },
});

export function Markdown({ source, className = 'prose' }: { source: string; className?: string }) {
  const html = useMemo(() => md.parse(source ?? '') as string, [source]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function CodeBlock({ code, lang = 'sql' }: { code: string; lang?: string }) {
  return <div className="prose" style={{ maxWidth: 'none' }}><pre data-lang={lang}><code dangerouslySetInnerHTML={{ __html: highlight(code, lang) }} /></pre></div>;
}
