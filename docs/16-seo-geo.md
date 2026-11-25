# 16. Référencement (SEO) et visibilité dans les assistants IA (GEO)

## 16.1 Ce qui est en place

| Élément | Où | Rôle |
|---|---|---|
| Pages publiques pré-générées | `apps/web/scripts/prerender.mjs` → `dist/seo/{en,fr}/…` | La plateforme est une application React : sans JavaScript, un robot ne voyait qu'une page vide. Chaque page publique (accueil, parcours et programme, certification, visite, inscription, confidentialité) est maintenant écrite en HTML à la construction, en anglais et en français, avec son vrai contenu : titres, programme chapitre par chapitre, domaines de l'examen, FAQ. React la remplace au démarrage. |
| Une adresse par langue | `?lang=fr` (anglais sans paramètre) | Google indexe les deux versions ; `hreflang` (en, fr, x-default) relie les deux. Le paramètre choisit aussi la langue de l'interface. |
| Balises de chaque page | `apps/web/src/seo/pages.json` + `Seo.tsx` | `title`, `description`, `keywords`, `canonical`, `hreflang`, Open Graph et Twitter (image de partage 1200 × 630 FR/EN), `robots`. Mises à jour à chaque changement de page. |
| Données structurées schema.org | JSON-LD dans les pages statiques | `EducationalOrganization`, `WebSite`, deux `Course` (formation dbt, SQL Bootcamp, avec leur programme), `FAQPage` (accueil, certification), `BreadcrumbList`. |
| FAQ visible | page Certification (`src/seo/Faq.tsx`) | Les mêmes questions-réponses que le JSON-LD, en FR/EN : le format le plus repris par Google et par les assistants IA. |
| `robots.txt` | généré | Ouvert à tous les moteurs **et aux robots IA** (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot…), fermé sur `/app`, `/admin`, `/api`, `/ide`, la connexion. |
| `sitemap.xml` | généré | Les pages publiques dans les deux langues, avec leurs alternatives `hreflang`. |
| `llms.txt` / `llms-full.txt` | généré | Résumé du site en Markdown pour les assistants IA ([llmstxt.org](https://llmstxt.org)) : chiffres clés, pages, domaines de l'examen, programme complet, FAQ FR/EN. |
| Espaces privés non indexés | nginx (`X-Robots-Tag`) + balise `robots` | Le tableau de bord, le portail admin et la connexion ne doivent jamais apparaître dans Google. |
| Manifeste web | `public/site.webmanifest` | Nom, icônes, couleur (mobile, onglets). |
| **Guides** (pages de contenu) | `/guides` et `/guides/<article>`, textes dans `apps/web/src/seo/guides/<article>/{fr,en}.md` | Articles qui répondent aux recherches fréquentes, avec données `Article` et fil d'Ariane, dans le sitemap et `llms.txt`, et liés depuis les menus. |

Les chiffres (chapitres, labs, questions, examens blancs) et le programme viennent du contenu du cours (`content/`) : ils se mettent à jour tout seuls à chaque déploiement. Les titres, descriptions, mots-clés et la FAQ se modifient dans `apps/web/src/seo/pages.json`.

L'adresse publique utilisée dans les liens canoniques est `https://$DOMAIN` (fichier `.env` de la VM), par défaut `https://training.learndbtlabs.com`.

## 16.2 Mots-clés visés

| Français | Anglais |
|---|---|
| formation dbt, cours dbt, apprendre dbt, dbt en français | dbt training, dbt course, learn dbt |
| certification dbt, certification dbt Analytics Engineering, préparation certification dbt, examen blanc dbt | dbt certification, dbt Analytics Engineering certification, dbt certification practice exam, dbt mock exam |
| formation Analytics Engineer, Analytics Engineering | Analytics Engineer training, Analytics Engineering course |
| formation SQL, SQL Bootcamp, apprendre SQL | SQL bootcamp, learn SQL |
| dbt Core, DuckDB, modern data stack, formation data engineering | dbt Core, DuckDB, modern data stack, data engineering training |

Google n'utilise plus la balise `keywords` pour classer les pages (Bing très peu) : ce qui compte, ce sont ces mots dans les **titres, descriptions, titres H1/H2 et le texte** des pages, ce qui est fait.

## 16.3 À faire une fois (par le propriétaire du domaine)

1. **Google Search Console** — https://search.google.com/search-console → *Ajouter une propriété* → type **Domaine** `learndbtlabs.com` → copier l'enregistrement **TXT** proposé → cPanel Namecheap → *Zone Editor* → `learndbtlabs.com` → *Add Record* → TXT, nom `learndbtlabs.com.`, valeur collée → revenir valider. Puis *Sitemaps* → ajouter `https://training.learndbtlabs.com/sitemap.xml`, et *Inspection de l'URL* → `https://training.learndbtlabs.com/` → *Demander l'indexation*.
2. **Bing Webmaster Tools** — https://www.bing.com/webmasters → *Importer depuis Google Search Console* (un clic) → soumettre le même sitemap. Bing alimente aussi ChatGPT Search, Copilot et DuckDuckGo.
3. **Vérifier les aperçus de partage** : https://www.linkedin.com/post-inspector/ et https://www.opengraph.xyz avec l'adresse de la plateforme.
4. **Tester les données structurées** : https://search.google.com/test/rich-results et https://validator.schema.org.

## 16.4 Pour monter dans les résultats (au fil du temps)

- **Le site principal `learndbtlabs.com`** (hébergement Namecheap) doit faire des liens vers `https://training.learndbtlabs.com/`, `/paths` et `/certification`, avec des textes de lien explicites (« formation dbt », « préparation à la certification dbt »).
- **Liens entrants** : profil LinkedIn de l'entreprise et des formateurs, posts LinkedIn avec l'image de partage, communauté dbt (dbt Slack, forums, Reddit r/dataengineering et r/dbt), annuaires de formations, partenaires écoles et entreprises.
- **Guides en ligne** : le guide complet de la certification, combien de temps pour la préparer, apprendre dbt de zéro, dbt expliqué simplement, le métier d'Analytics Engineer. **Ajouter un guide** : un dossier `apps/web/src/seo/guides/<slug>/` avec `fr.md` et `en.md`, et une entrée dans `index.json` (titre, description, date) ; il apparaît automatiquement dans la liste, le sitemap, `llms.txt` et les pages statiques.
- **Contenu** : la recherche « certification dbt » et « formation dbt » est peu concurrentielle en français. Une page ou un article par question fréquente (« Comment se passe l'examen dbt Analytics Engineering ? », « dbt vs SQL : par où commencer ? », « Combien de temps pour préparer la certification dbt ? ») attire du trafic et est très cité par les assistants IA. Ces pages peuvent être ajoutées dans `pages.json` (texte) et une route React.
- **GEO (assistants IA)** : des phrases factuelles et chiffrées (nombre de chapitres, de labs, durée de l'examen…), des questions-réponses claires, `llms.txt` à jour, et les mêmes informations sur LinkedIn et le site principal : les assistants recoupent leurs sources.
- **Mesurer** : Search Console (impressions et clics par mot-clé), la page *Admin → Visits* (source des visiteurs : Google, Bing, ChatGPT, Perplexity…).
