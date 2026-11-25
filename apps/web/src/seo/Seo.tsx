import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getLocale } from '../i18n';
import SEO from './pages.json';
import GUIDES from './guides/index.json';

/**
 * Head tags of every page, kept in step with the route: title, description, canonical URL, the two language versions
 * (hreflang), Open Graph / Twitter cards and robots. Public pages are indexed; the learner and admin areas are not.
 * The same data (pages.json) is used at build time to write the static HTML of the public pages (scripts/prerender.mjs),
 * so crawlers that do not run JavaScript see the same titles and content.
 */
type Lang = 'en' | 'fr';
export const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, '') || SEO.site.defaultUrl;

/** Public URL of a page in a language: English is the default (no parameter), French has ?lang=fr. */
export const pageUrl = (path: string, lang: Lang) => `${SITE_URL}${path}${lang === 'fr' ? '?lang=fr' : ''}`;

const PRIVATE = /^\/(app|admin|onboarding|account-status|reset-password|forgot-password)(\/|$)/;

function setMeta(attr: 'name' | 'property', key: string, value: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (value === null) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.content = value;
}
function setLink(rel: string, href: string | null, hreflang?: string) {
  const sel = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector<HTMLLinkElement>(sel);
  if (href === null) { el?.remove(); return; }
  if (!el) { el = document.createElement('link'); el.rel = rel; if (hreflang) el.hreflang = hreflang; document.head.appendChild(el); }
  el.href = href;
}

export function Seo() {
  const { pathname } = useLocation();
  useEffect(() => {
    const lang = getLocale() as Lang;
    const guide = GUIDES.find((g) => `/guides/${g.slug}` === pathname);
    const brand = (m: { title: string; description: string }) => ({ ...m, title: `${m.title} — ${SEO.site.name}` });
    const page = guide ? { path: pathname, index: true, en: brand(guide.en), fr: brand(guide.fr) } : SEO.pages.find((p) => p.path === pathname);
    const indexable = !!page?.index && !PRIVATE.test(pathname);
    const meta = page?.[lang];
    document.title = meta?.title ?? SEO.site.name;
    setMeta('name', 'description', meta?.description ?? null);
    setMeta('name', 'keywords', indexable ? SEO.site.keywords[lang].join(', ') : null);
    setMeta('name', 'robots', indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, nofollow');
    setLink('canonical', indexable ? pageUrl(pathname, lang) : null);
    setLink('alternate', indexable ? pageUrl(pathname, 'en') : null, 'en');
    setLink('alternate', indexable ? pageUrl(pathname, 'fr') : null, 'fr');
    setLink('alternate', indexable ? pageUrl(pathname, 'en') : null, 'x-default');
    setMeta('property', 'og:title', meta?.title ?? SEO.site.name);
    setMeta('property', 'og:description', meta?.description ?? null);
    setMeta('property', 'og:url', indexable ? pageUrl(pathname, lang) : null);
    setMeta('property', 'og:locale', lang === 'fr' ? 'fr_FR' : 'en_US');
    setMeta('property', 'og:locale:alternate', lang === 'fr' ? 'en_US' : 'fr_FR');
    setMeta('property', 'og:image', `${SITE_URL}${SEO.site.ogImage[lang]}`);
    setMeta('name', 'twitter:title', meta?.title ?? SEO.site.name);
    setMeta('name', 'twitter:description', meta?.description ?? null);
    setMeta('name', 'twitter:image', `${SITE_URL}${SEO.site.ogImage[lang]}`);
  }, [pathname]);
  return null;
}
