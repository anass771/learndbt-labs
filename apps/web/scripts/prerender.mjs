/**
 * SEO / GEO build step, run after `vite build`:
 *
 *   - dist/seo/<en|fr>/<page>/index.html  static HTML of every public page in both languages: title, description,
 *     canonical, hreflang, Open Graph, Twitter, schema.org JSON-LD, and the page's real text (headings, curriculum,
 *     exam domains, FAQ) inside #root, so crawlers and AI assistants that do not run JavaScript read the content.
 *     React replaces it when the app starts. nginx serves these files for the public URLs (infra/nginx.conf).
 *   - dist/robots.txt, dist/sitemap.xml (with the language alternates), dist/llms.txt and dist/llms-full.txt
 *     (https://llmstxt.org: a Markdown summary of the site for AI assistants).
 *   - dist/index.html (the app shell for every other URL) gets `noindex`.
 *
 * Texts come from src/seo/pages.json and from the course content (content/), in English and French.
 * The public URL is VITE_SITE_URL (default https://training.learndbtlabs.com).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { marked } from 'marked';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const root = path.resolve(web, '../..');
const dist = path.join(web, 'dist');
const SEO = JSON.parse(fs.readFileSync(path.join(web, 'src/seo/pages.json'), 'utf8'));
const GUIDES = JSON.parse(fs.readFileSync(path.join(web, 'src/seo/guides/index.json'), 'utf8'));
const guideMd = (slug, lang) => fs.readFileSync(path.join(web, 'src/seo/guides', slug, `${lang}.md`), 'utf8');
// Guides are pages too: one per article, with its Markdown text
for (const g of GUIDES) SEO.pages.push({ path: `/guides/${g.slug}`, index: true, priority: 0.8, changefreq: 'monthly', guide: g, en: { ...g.en, title: `${g.en.title} — LearnDBT Labs`, h1: g.en.title }, fr: { ...g.fr, title: `${g.fr.title} — LearnDBT Labs`, h1: g.fr.title } });
const SITE = (process.env.VITE_SITE_URL || SEO.site.defaultUrl).replace(/\/$/, '');
const LANGS = ['en', 'fr'];
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md2text = (s) => String(s ?? '').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const url = (p, lang) => `${SITE}${p}${lang === 'fr' ? '?lang=fr' : ''}`;

// ── Course content, in both languages ───────────────────────────────────────────────────────────────────
const contentDir = path.join(root, 'content');
const readYaml = (f) => YAML.parse(fs.readFileSync(f, 'utf8'));
const units = (lang, doc) => {
  const f = path.join(contentDir, 'i18n', lang, `${doc}.yaml`);
  return fs.existsSync(f) ? readYaml(f)?.units ?? {} : {};
};
/** A text of the content in a language: the source text if it is written in that language, else its translation. */
const tr = (lang, doc, key, source, sourceLang) => (lang === sourceLang ? source : units(lang, doc)[key]?.t ?? source);

const modules = fs.readdirSync(path.join(contentDir, 'modules')).filter((f) => f.endsWith('.yaml'))
  .map((f) => readYaml(path.join(contentDir, 'modules', f)))
  .filter((m) => m && m.id && (m.status ?? 'published') === 'published')
  .sort((a, b) => a.order - b.order);
const docOf = (m) => (m.id.startsWith('sb') ? m.id.split('-')[0] : m.id);
const srcLang = (m) => (m.id.startsWith('sb') ? 'fr' : 'en');
const modText = (m, lang, key) => md2text(tr(lang, docOf(m), key, m[key], srcLang(m)));

// Parts: from the API's PHASES list; French names from the interface dictionary
const analytics = fs.readFileSync(path.join(root, 'apps/api/src/services/analytics.ts'), 'utf8');
const PHASES = [...analytics.matchAll(/\{ phase: (\d+), code: '([^']+)', title: '([^']+)', description: '([^']+)' \}/g)]
  .map(([, phase, code, title, description]) => ({ phase: Number(phase), code, title, description }));
const FR_UI = Object.fromEntries([...fs.readFileSync(path.join(web, 'src/i18n/fr.ts'), 'utf8').matchAll(/^\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'),?\s*$/gm)]
  .map(([, k, v]) => { try { return [JSON.parse(k.replace(/^'|'$/g, '"')), JSON.parse(v.replace(/^'|'$/g, '"'))]; } catch { return [null, null]; } }));
const ui = (lang, s) => (lang === 'fr' ? FR_UI[s] ?? s : s);

const cert = readYaml(path.join(contentDir, 'certification.yaml'));
const plans = readYaml(path.join(contentDir, 'plans.yaml'));
const mock = readYaml(path.join(contentDir, 'mock-exams.yaml'));
const COUNTS = {
  chapters: modules.filter((m) => m.phase <= 9).length,
  sql: modules.filter((m) => m.phase > 9).length,
  lessons: modules.reduce((a, m) => a + (m.lessons?.length ?? 0), 0),
  labs: modules.reduce((a, m) => a + (m.labs?.length ?? 0), 0),
  questions: modules.reduce((a, m) => a + (m.quiz?.questions?.length ?? 0), 0) + (mock.bank?.length ?? 0),
  mocks: (mock.exams ?? []).filter((e) => e.num_questions >= cert.exam.questions).length || 3,
};

const T = {
  en: {
    nav: ['Home', 'Learning paths & curriculum', 'Certification', 'Guides', 'Platform tour', 'Request access'],
    other: 'Version française', features: 'What you get',
    feat: [
      `${COUNTS.chapters} dbt chapters from the first project to production, and a SQL Bootcamp of ${COUNTS.sql} modules.`,
      `${COUNTS.labs} hands-on labs in VS Code with dbt Core and DuckDB, in your browser, checked automatically.`,
      `${COUNTS.questions} quiz and exam questions, and ${COUNTS.mocks} timed mock exams of ${cert.exam.questions} questions in ${cert.exam.duration_minutes} minutes.`,
      'An error notebook, flashcards, an English–French glossary and cheat sheets to revise.',
      'Your readiness for the dbt Analytics Engineering certification, measured domain by domain.',
    ],
    curriculum: 'Curriculum', part: 'Part', min: 'min', domains: 'Exam domains', weight: 'of the exam', plans: 'Learning paths', faq: 'Frequently asked questions',
    footer: 'LearnDBT Labs — a hands-on training platform for dbt and Analytics Engineering. dbt is a trademark of dbt Labs, Inc.; this platform is independent.',
  },
  fr: {
    nav: ['Accueil', 'Parcours et programme', 'Certification', 'Guides', 'Visite de la plateforme', 'Demander un accès'],
    other: 'English version', features: 'Ce que tu obtiens',
    feat: [
      `${COUNTS.chapters} chapitres dbt, du premier projet à la production, et un SQL Bootcamp de ${COUNTS.sql} modules.`,
      `${COUNTS.labs} labs pratiques dans VS Code avec dbt Core et DuckDB, dans ton navigateur, corrigés automatiquement.`,
      `${COUNTS.questions} questions de quiz et d'examen, et ${COUNTS.mocks} examens blancs chronométrés de ${cert.exam.questions} questions en ${cert.exam.duration_minutes} minutes.`,
      'Un carnet d\'erreurs, des flashcards, un glossaire anglais–français et des fiches mémo pour réviser.',
      'Ton niveau de préparation à la certification dbt Analytics Engineering, mesuré domaine par domaine.',
    ],
    curriculum: 'Programme', part: 'Partie', min: 'min', domains: 'Domaines de l\'examen', weight: 'de l\'examen', plans: 'Parcours', faq: 'Questions fréquentes',
    footer: 'LearnDBT Labs — une plateforme de formation pratique à dbt et à l\'Analytics Engineering. dbt est une marque de dbt Labs, Inc. ; cette plateforme est indépendante.',
  },
};
const NAV_PATHS = ['/', '/paths', '/certification', '/guides', '/demo', '/register'];

// ── Page bodies ─────────────────────────────────────────────────────────────────────────────────────────
function curriculumHtml(lang, withSummaries) {
  return PHASES.filter((p) => modules.some((m) => m.phase === p.phase)).map((p) => {
    const mods = modules.filter((m) => m.phase === p.phase);
    const items = mods.map((m) => `<li><strong>${esc(modText(m, lang, 'title'))}</strong>${withSummaries && m.summary ? ` — ${esc(modText(m, lang, 'summary'))}` : ''}${m.minutes ? ` <small>(${Math.round(m.minutes / 60 * 10) / 10} h)</small>` : ''}</li>`).join('');
    return `<section><h3>${esc(T[lang].part)} ${esc(p.code)} — ${esc(ui(lang, p.title))}</h3><p>${esc(ui(lang, p.description))}</p><ul>${items}</ul></section>`;
  }).join('\n');
}
function domainsHtml(lang, withObjectives) {
  return cert.domains.filter((d) => d.weight > 0).map((d, i) => {
    const name = tr(lang, '_cert', `domains/${d.id}/name`, d.name, 'en');
    const objs = withObjectives ? `<ul>${d.objectives.map((o) => `<li>${esc(md2text(tr(lang, '_cert', `domains/${d.id}/objectives/${o.id}/text`, o.text, 'en')))}</li>`).join('')}</ul>` : '';
    return `<li><strong>${esc(name)}</strong> — ${d.weight} % ${esc(T[lang].weight)}${objs}</li>`;
  }).join('');
}
const faqHtml = (lang) => `<section><h2>${esc(T[lang].faq)}</h2>${SEO.faq[lang].map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>`;
function plansHtml(lang) {
  return `<ul>${plans.filter((p) => p.modules !== 'custom').map((p) => `<li><strong>${esc(tr(lang, '_plans', `plans/${p.id}/name`, p.name, 'en'))}</strong> — ${esc(tr(lang, '_plans', `plans/${p.id}/description`, p.description, 'en'))} (~${p.weekly_hours} h / ${lang === 'fr' ? 'semaine' : 'week'})</li>`).join('')}</ul>`;
}

function bodyHtml(page, lang) {
  const m = page[lang];
  const t = T[lang];
  const nav = NAV_PATHS.map((p, i) => `<a href="${esc(url(p, lang))}">${esc(t.nav[i])}</a>`).join(' · ');
  const other = lang === 'fr' ? 'en' : 'fr';
  let main = `<h1>${esc(m.h1 ?? m.title)}</h1>\n<p>${esc(m.intro ?? m.description)}</p>`;
  if (page.path === '/') {
    main += `\n<section><h2>${esc(t.features)}</h2><ul>${t.feat.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>`;
    main += `\n<section><h2>${esc(t.curriculum)}</h2>${curriculumHtml(lang, false)}</section>`;
    main += `\n<section><h2>${esc(t.domains)}</h2><ul>${domainsHtml(lang, false)}</ul></section>`;
    main += '\n' + faqHtml(lang);
  } else if (page.path === '/paths') {
    main += `\n<section><h2>${esc(t.plans)}</h2>${plansHtml(lang)}</section>`;
    main += `\n<section><h2>${esc(t.curriculum)}</h2>${curriculumHtml(lang, true)}</section>`;
  } else if (page.guide) {
    main = `<article><h1>${esc(m.h1)}</h1><p><small>${lang === 'fr' ? 'Mis à jour le' : 'Updated on'} ${esc(page.guide.date)}</small></p>\n${marked.parse(guideMd(page.guide.slug, lang))}</article>`;
    main += `\n<section><h2>${lang === 'fr' ? 'Autres guides' : 'Other guides'}</h2><ul>${GUIDES.filter((x) => x.slug !== page.guide.slug).map((x) => `<li><a href="${esc(url(`/guides/${x.slug}`, lang))}">${esc(x[lang].title)}</a></li>`).join('')}</ul></section>`;
  } else if (page.path === '/guides') {
    main += `\n<ul>${GUIDES.map((x) => `<li><a href="${esc(url(`/guides/${x.slug}`, lang))}"><strong>${esc(x[lang].title)}</strong></a> — ${esc(x[lang].description)}</li>`).join('')}</ul>`;
  } else if (page.path === '/certification') {
    main += `\n<section><h2>${esc(t.domains)}</h2><ul>${domainsHtml(lang, true)}</ul></section>`;
    main += '\n' + faqHtml(lang);
  }
  return `<div class="seo-static" lang="${lang}"><header><a href="${esc(url('/', lang))}"><strong>LearnDBT Labs</strong></a><nav>${nav} · <a href="${esc(url(page.path, other))}" hreflang="${other}">${esc(t.other)}</a></nav></header>\n<main>${main}</main>\n<footer><p>${esc(t.footer)}</p></footer></div>`;
}

// ── Structured data (schema.org) ────────────────────────────────────────────────────────────────────────
const ORG = { '@type': 'EducationalOrganization', '@id': `${SITE}/#org`, name: SEO.site.name, url: `${SITE}/`, logo: `${SITE}${SEO.site.logo}` };
function jsonLd(page, lang) {
  const m = page[lang];
  const graph = [ORG];
  const crumbs = (name) => ({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: T[lang].nav[0], item: url('/', lang) },
    { '@type': 'ListItem', position: 2, name, item: url(page.path, lang) },
  ] });
  const course = {
    '@type': 'Course', '@id': `${SITE}/#course-dbt`, name: lang === 'fr' ? 'Formation dbt et préparation à la certification dbt Analytics Engineering' : 'dbt training and dbt Analytics Engineering certification prep',
    description: SEO.pages[0][lang].description, provider: { '@id': `${SITE}/#org` }, url: url('/paths', lang), inLanguage: ['en', 'fr'],
    educationalLevel: lang === 'fr' ? 'Débutant à avancé' : 'Beginner to advanced', teaches: ['dbt Core', 'SQL', 'Analytics Engineering', 'data testing', 'CI/CD for data'],
    coursePrerequisites: lang === 'fr' ? 'Aucun : le SQL Bootcamp couvre les bases de SQL.' : 'None: the SQL Bootcamp covers SQL basics.',
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: `PT${Math.round(modules.filter((x) => x.phase <= 9).reduce((a, x) => a + (x.minutes ?? 0), 0) / 60)}H` },
    syllabusSections: PHASES.filter((p) => p.phase <= 9 && modules.some((x) => x.phase === p.phase)).map((p) => ({ '@type': 'Syllabus', name: `${T[lang].part} ${p.code} — ${ui(lang, p.title)}`, description: ui(lang, p.description) })),
  };
  const sql = {
    '@type': 'Course', '@id': `${SITE}/#course-sql`, name: 'SQL Bootcamp', description: lang === 'fr' ? 'SQL du premier SELECT aux fonctions de fenêtrage, CTE, vues et performance, avec des exercices corrigés dans le navigateur (DuckDB).' : 'SQL from the first SELECT to window functions, CTEs, views and performance, with exercises checked in the browser (DuckDB).',
    provider: { '@id': `${SITE}/#org` }, url: url('/paths', lang), inLanguage: ['fr', 'en'], educationalLevel: lang === 'fr' ? 'Débutant' : 'Beginner',
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' },
  };
  if (page.guide) {
    graph.push({ '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: T[lang].nav[0], item: url('/', lang) },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: url('/guides', lang) },
      { '@type': 'ListItem', position: 3, name: m.h1, item: url(page.path, lang) },
    ] });
  } else if (page.path === '/') {
    graph.push({ '@type': 'WebSite', '@id': `${SITE}/#site`, name: SEO.site.name, url: `${SITE}/`, inLanguage: ['en', 'fr'], publisher: { '@id': `${SITE}/#org` } }, course, sql);
  } else {
    graph.push(crumbs(m.h1 ?? m.title));
    if (page.path === '/paths') graph.push(course, sql);
  }
  if (page.guide) {
    graph.push({ '@type': 'Article', headline: m.h1, description: m.description, inLanguage: lang, datePublished: page.guide.date, dateModified: page.guide.date,
      author: { '@id': `${SITE}/#org` }, publisher: { '@id': `${SITE}/#org` }, image: `${SITE}${SEO.site.ogImage[lang]}`, mainEntityOfPage: url(page.path, lang) });
  }
  if (page.path === '/certification') {
    graph.push({ '@type': 'FAQPage', mainEntity: SEO.faq[lang].map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ── Head tags ───────────────────────────────────────────────────────────────────────────────────────────
function head(page, lang) {
  const m = page[lang];
  const img = `${SITE}${SEO.site.ogImage[lang]}`;
  const idx = page.index;
  return [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}" />`,
    idx ? `<meta name="keywords" content="${esc(SEO.site.keywords[lang].join(', '))}" />` : '',
    `<meta name="robots" content="${idx ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, nofollow'}" />`,
    idx ? `<link rel="canonical" href="${esc(url(page.path, lang))}" />` : '',
    idx ? LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(url(page.path, l))}" />`).join('\n    ') : '',
    idx ? `<link rel="alternate" hreflang="x-default" href="${esc(url(page.path, 'en'))}" />` : '',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(SEO.site.name)}" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(url(page.path, lang))}" />`,
    `<meta property="og:image" content="${esc(img)}" />`,
    `<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />`,
    `<meta property="og:locale" content="${lang === 'fr' ? 'fr_FR' : 'en_US'}" />`,
    `<meta property="og:locale:alternate" content="${lang === 'fr' ? 'en_US' : 'fr_FR'}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    `<meta name="twitter:image" content="${esc(img)}" />`,
    idx ? `<script type="application/ld+json">${jsonLd(page, lang)}</script>` : '',
  ].filter(Boolean).join('\n    ');
}

// ── Write the files ─────────────────────────────────────────────────────────────────────────────────────
// (idempotent: a robots tag left by a previous run is removed first)
const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8').replace(/\s*<meta name="robots"[^>]*>/g, '');
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html: <div id="root"></div> not found');
const withHead = (html, tags) => html.replace(/<title>[^<]*<\/title>/, '').replace('</head>', `    ${tags}\n  </head>`);

let n = 0;
for (const page of SEO.pages) {
  for (const lang of LANGS) {
    let html = withHead(template, head(page, lang)).replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
    html = html.replace('<div id="root"></div>', `<div id="root">${bodyHtml(page, lang)}</div>`);
    const dir = path.join(dist, 'seo', lang, page.path.replace(/^\//, ''));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    n++;
  }
}
// The app shell (learner and admin areas, and any other URL) is not indexed.
fs.writeFileSync(path.join(dist, 'index.html'), withHead(template, '<title>LearnDBT Labs</title>\n    <meta name="robots" content="noindex, nofollow" />'));

// robots.txt: everything public is open, to search engines and to AI assistants (GEO); private areas are not.
const PRIVATE = ['/app/', '/admin/', '/api/', '/ide/', '/ws-api/', '/onboarding', '/account-status', '/reset-password', '/forgot-password', '/login'];
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot', 'Meta-ExternalAgent', 'Amazonbot', 'DuckAssistBot', 'MistralAI-User'];
const rules = PRIVATE.map((p) => `Disallow: ${p}`).join('\n');
fs.writeFileSync(path.join(dist, 'robots.txt'), [
  '# LearnDBT Labs — public pages are open to search engines and AI assistants.',
  `User-agent: *\nAllow: /\n${rules}`,
  ...AI_BOTS.map((b) => `User-agent: ${b}\nAllow: /\n${rules}`),
  `Sitemap: ${SITE}/sitemap.xml`, '',
].join('\n\n'));

// sitemap.xml with the French / English alternates of every public page
const entries = SEO.pages.filter((p) => p.index).flatMap((p) => LANGS.map((lang) => `  <url>
    <loc>${esc(url(p.path, lang))}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq ?? 'monthly'}</changefreq>
    <priority>${(p.priority ?? 0.5).toFixed(1)}</priority>
${LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${esc(url(p.path, l))}" />`).join('\n')}
    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(url(p.path, 'en'))}" />
  </url>`));
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`);

// llms.txt (short) and llms-full.txt (every chapter with its summary), for AI assistants
const home = SEO.pages[0];
const partsMd = (lang, full) => PHASES.filter((p) => modules.some((m) => m.phase === p.phase)).map((p) => {
  const mods = modules.filter((m) => m.phase === p.phase);
  return `### ${T[lang].part} ${p.code} — ${ui(lang, p.title)}\n${ui(lang, p.description)}\n\n${mods.map((m) => `- ${modText(m, lang, 'title')}${full && m.summary ? `: ${modText(m, lang, 'summary')}` : ''}`).join('\n')}`;
}).join('\n\n');
const llms = (full) => `# ${SEO.site.name}

> ${home.en.description}

${home.en.intro}

## Key facts
${T.en.feat.map((f) => `- ${f}`).join('\n')}
- Exam covered: ${cert.exam.name} (${cert.guide_version}): ${cert.exam.questions} questions, ${cert.exam.duration_minutes} minutes.
- Languages: English and French (interface and SQL Bootcamp; dbt chapters in English, French translation in progress).
- Access: request an account; an administrator validates it.

## Pages
${SEO.pages.filter((p) => p.index).map((p) => `- [${p.en.h1 ?? p.en.title}](${url(p.path, 'en')}): ${p.en.description}`).join('\n')}
- French version of each page: add \`?lang=fr\` (for example ${url('/', 'fr')}).

## Guides
${GUIDES.map((g) => `- [${g.en.title}](${url(`/guides/${g.slug}`, 'en')}): ${g.en.description}`).join('\n')}

## Exam domains
${cert.domains.filter((d) => d.weight > 0).map((d) => `- ${d.name} (${d.weight} %)${full ? `: ${d.objectives.map((o) => md2text(o.text)).join('; ')}` : ''}`).join('\n')}

## Curriculum
${partsMd('en', full)}

## FAQ
${SEO.faq.en.map((f) => `### ${f.q}\n${f.a}`).join('\n\n')}

## En français
> ${home.fr.description}

${SEO.faq.fr.map((f) => `### ${f.q}\n${f.a}`).join('\n\n')}
${full ? `\n## Programme (français)\n${partsMd('fr', true)}\n` : ''}`;
fs.writeFileSync(path.join(dist, 'llms.txt'), llms(false));
fs.writeFileSync(path.join(dist, 'llms-full.txt'), llms(true));

console.log(`SEO: ${n} static pages, sitemap (${entries.length} URLs), robots.txt, llms.txt — site ${SITE}`);
