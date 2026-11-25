# LearnDBT Labs

Plateforme de formation **pratique** à dbt et au métier d'Analytics Engineer : parcours personnalisés, VS Code
intégré, terminal Unix réel isolé par utilisateur, labs validés automatiquement, quiz, Error Notebook,
Certification Center et examens blancs alignés sur l'examen **dbt Analytics Engineer**.

> Contenu = le livre **dbt-bible** (`reference/dbt-bible`) : 28 chapitres (un module par chapitre) en 10 parties · ~360 leçons · 650+ questions aux 7 formats de l'examen · 3 examens blancs de 65 questions · objectifs du guide officiel 2026 (dbt Core 1.11)

## Livrables de conception

| # | Document |
|---|---|
| 1 | [Analyse détaillée du produit](docs/01-analyse-produit.md) |
| 2 | [Architecture technique](docs/02-architecture.md) |
| 3 | [Modèle de données](docs/03-modele-de-donnees.md) |
| 4 | [Pages et fonctionnalités](docs/04-pages-et-fonctionnalites.md) |
| 5 | [Structure des parcours de formation](docs/05-parcours-de-formation.md) |
| 6 | [Matrice Module → Chapitres → Compétences → Labs → Quiz → Objectifs](docs/06-matrice-modules.md) *(générée)* |
| 7 | [Design system](docs/07-design-system.md) |
| 8 | [Plan de développement](docs/08-plan-de-developpement.md) |
| 9 | [Audit d'accessibilité WCAG 2.1 AA](docs/09-audit-accessibilite.md) |
| 10 | [POC « VS Code par utilisateur » sur VPS gratuit](docs/10-poc-vps-gratuit.md) — mise en œuvre du dossier d'architecture, déploiement Oracle Always Free |
| 11 | [Validation des comptes, emails et portail administrateur](docs/11-comptes-et-portail-admin.md) |
| 12 | [Discussions sous les leçons et les étapes de lab](docs/12-discussions.md) |
| 13 | [Félicitations : feu d'artifice en fin de leçon, lab, module, phase et parcours](docs/13-felicitations.md) |
| 14 | [Badges et retour d'expérience](docs/14-badges-et-avis.md) |
| 16 | [Référencement (SEO) et visibilité dans les assistants IA (GEO)](docs/16-seo-geo.md) |

## Structure du dépôt

```text
apps/api/              Backend : Fastify + node:sqlite (auth, plans, progression, quiz, certification, admin)
apps/web/              Frontend : React + Vite (design system, dashboard, cours, quiz, workspace Monaco + xterm)
services/workspace/    Workspace Service : fichiers, autosave, historique, terminal, validation des labs
infra/                 Image sandbox (dbt + DuckDB + Git), Dockerfiles, nginx
content/               Curriculum source : modules, quiz, labs, plans, objectifs de certification, template dbt
scripts/               Lancement dev, génération du dataset et de la matrice
```

## Démarrage rapide (développement)

Prérequis : Node.js ≥ 22.13, Python 3 ; Docker recommandé.

```bash
npm install
```

Construire l'image sandbox (un conteneur isolé par apprenant) :

```bash
docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace:latest .
```

Lancer l'API (4000), le Workspace Service (4100) et le frontend (5173) :

```bash
npm run dev
```

Ouvrir http://127.0.0.1:5173. Comptes de démo : `demo@learndbt.dev` / `demo1234` (apprenant) et
`admin@learndbt.dev` / `admin1234` (administrateur) — désactivables avec `SEED_DEMO=false`.
Les nouveaux comptes attendent la validation d'un administrateur (portail `/admin`).

**Sans Docker**, le service bascule sur le driver `local` (commandes exécutées sur l'hôte, **sans isolation —
développement uniquement**). Il faut alors dbt dans le `PATH` :

```bash
python3.13 -m venv .venv && .venv/bin/pip install "dbt-core~=1.11.0" "dbt-duckdb~=1.11.0" "duckdb==1.5.6" "duckdb-cli==1.5.6" pandas
```

dbt 1.11 fonctionne avec Python 3.10 à 3.13, **pas 3.14** (dbt ne démarre pas). Sans `python3.13` sur la machine :
`uv venv -p 3.13 .venv && uv pip install -p .venv ...` (uv télécharge la bonne version de Python).

```bash
WORKSPACE_DRIVER=local WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run dev
```

## Tests

```bash
npm test
```

```bash
WORKSPACE_LOCAL_PATH=$PWD/.venv/bin npm run test:e2e -w services/workspace
```

```bash
npm run typecheck
```

- `npm test` : API (55 tests : contenu du livre, notation des 7 formats de questions, auth, CSRF, sessions, progression, Error Notebook, examens blancs fixes, pièges, glossaire, cartes mémoire, exercices SQL — chaque solution exécutée avec DuckDB-WASM, explication des erreurs SQL, mission du jour, entraînement par objectif, bilan de chapitre, surlignages, isolation des utilisateurs, admin versionné, badges, discussions…) et Workspace Service (10 tests : confinement des chemins, historique, jetons, validateur).
- `test:e2e` : provisionne **chaque lab**, vérifie qu'il échoue avant tout travail, applique une solution de référence et vérifie que toutes les étapes passent avec un vrai dbt 1.11 + DuckDB 1.5 (**21/21** ; le SQL du chapitre 4 se pratique dans le navigateur).
- `test:reference` : chaque instantané du projet de référence (jaffle ch06–ch25, ShopFlow m00–m14) se construit (**35/35**).

## Contenu

Le curriculum est généré depuis le livre **dbt-bible** (sources LaTeX dans `reference/dbt-bible`) :

```bash
python3 scripts/book/figures.py      # schémas TikZ → SVG (apps/web/public/book/figs), nécessite pdflatex
python3 scripts/book/convert.py      # chapitres → content/modules/cNN-*.yaml, examens blancs → content/mock-exams.yaml
python3 scripts/book/check.py        # contrôle de cohérence de toutes les questions
python3 scripts/book/extras.py       # pièges, glossaire FR, fiches mémo → content/practice/*.yaml (après convert.py)
npx tsx scripts/book/sql/expected.ts # labs SQL du chapitre 4 → content/practice/sql.yaml (résultats attendus)
python3 scripts/book/build-materials.py  # dossier ~/dbt-bible du livre → apps/web/public/downloads/dbt-bible.zip (après un changement de content/reference)
```

**SQL dans le navigateur (chapitre 4).** La base d'exercice du livre (`content/templates/practice`) tourne dans le
navigateur avec **DuckDB-WASM**. Chaque exemple SQL des leçons est un seul bloc : la requête et son résultat, exécutés
sur place (bouton Edit pour la modifier). Chaque section se termine par un **lab de pratique** : le concept, sa
syntaxe, puis des exercices où l'apprenant écrit la requête complète (49 exercices pour 17 sections) ; la leçon
« 4.19 Synthesis labs » propose **3 labs de synthèse** difficiles. Les exercices sont dans
`scripts/book/sql/exercises.yaml`. Le navigateur envoie le résultat de la requête (chaque valeur convertie en texte par
DuckDB) ; l'API le compare au résultat attendu, calculé avec le même moteur.
Plus de VS Code pour le SQL : les labs dans l'espace de travail commencent avec dbt (chapitre 6).

Les **cartes mémoire** (pièges du chapitre 27, questions ratées, termes du glossaire) suivent une répétition espacée
en 5 boîtes (révision après 1, 3, 7, 21 et 60 jours, 15 nouvelles cartes par jour). Les questions **DOMC** suivent les
règles de l'examen partout : une option à la fois, OUI ou NON, sans retour en arrière.

Un chapitre = un module : chaque section devient une leçon (encadrés du livre en callouts), le « Check yourself »
devient le quiz (formats : choix unique/multiple, DOMC, hotspot, build list, matching, texte à compléter). Les labs
sont décrits dans `scripts/book/labs/cNN.yaml` : chaque étape reprend l'encadré « Hands-on lab » du livre, adapté à
l'espace de travail, avec ses vérifications automatiques (solutions de référence dans `services/workspace/test/solutions.ts`).
Les chapitres dont les labs n'ont pas encore été refaits réutilisent provisoirement les labs précédents (`legacy:`).

Le curriculum vit dans `content/` (YAML relu en revue de code) et est importé au premier démarrage ; une nouvelle
édition du catalogue (aucun module existant) est importée automatiquement au démarrage suivant. Ensuite,
l'interface **Administration** permet de modifier plans, modules, leçons, labs, quiz, questions, examens blancs,
domaines et objectifs de certification sans toucher au code ; chaque modification est versionnée et restaurable.

```bash
npm run seed -- --content
```

réimporte le catalogue depuis les YAML (l'historique des utilisateurs est conservé), et

```bash
npm run matrix
```

régénère la matrice de couverture `docs/06-matrice-modules.md`.

### SQL Bootcamp (cours SQL en français)

Un cours SQL complet, intégré à **tous les plans de formation** (juste après « Start here », avant les chapitres dbt), généré à partir des quatre PDF de `reference/sql-bootcamp/` (résumé en français du cours « SQL Full Course » de Data with Baraa) :

- **38 modules** `content/modules/sb*.yaml` : 34 chapitres en trois niveaux (débutant, intermédiaire, avancé) et 4 parties de projets guidés (data warehouse, analyse exploratoire, analytique avancée). Ils sont ajoutés à chaque plan par `tracks: [sql-bootcamp]` dans `content/plans.yaml` ; les sessions en cours reçoivent ces modules au prochain import du contenu (progression conservée). Pas de page ni de plan séparés.
- **Exemples exécutables** : les requêtes du cours qui tournent sur les bases d'exercice deviennent des blocs « Run » (DuckDB dans le navigateur). Le cours est écrit pour SQL Server : la syntaxe est adaptée quand il le faut (`TOP` → `LIMIT`, `GETDATE`, `ISNULL`, `DATEADD`…), et la version d'origine reste affichée.
- **Labs** : les énoncés du cours (« Tâche », « Énoncé », « Écris la requête… ») deviennent les exercices d'un lab à la fin de leur section, avec la requête complète à écrire et la vérification automatique (`content/practice/sql-bootcamp.yaml`).
- **Bases d'exercice** : `MyDatabase` (`customers`, `orders`) et `SalesDB` (schéma `Sales`), reconstituées à partir des tableaux du cours dans `content/templates/practice/bootcamp.sql`.
- **Non exécutable dans le navigateur** : procédures stockées, triggers, index, plans d'exécution, partitions, et le projet data warehouse (ses 6 fichiers CSV ne sont pas dans les PDF). Ces chapitres sont des leçons à lire et à pratiquer sur SQL Server.

Régénération (dans cet ordre) :

```bash
python3 scripts/bootcamp/convert.py     # PDF → modules, leçons et schémas (apps/web/public/bootcamp/figs)
npx tsx scripts/bootcamp/labs.ts        # exemples exécutables + labs avec résultats attendus
```
### Deux langues : français et anglais

Toute l'interface (apprenant et portail formateur) existe en français et en anglais ; les **termes techniques** (dbt, model, source, CI/CD, SELECT…) ne sont jamais traduits.

- **Choix de la langue** : le bouton `FR | EN` de chaque barre du haut. Il est enregistré sur le compte (`PUT /api/me/locale`), gardé dans le navigateur pour les visiteurs, et envoyé à l'API dans l'en-tête `x-lang`. La page se recharge au changement.
- **Textes de l'interface** : `t('English text')` (apps/web/src/i18n). La clé est le texte anglais, `{0}` `{1}` reçoivent les arguments ; `tx()` pour une phrase qui contient des éléments (`tx('Read {0}', <b>…</b>)`), `tn()` pour le pluriel. Les textes français sont dans `apps/web/src/i18n/fr.ts`.
- **Textes écrits par l'API** (mission du jour, recommandations, comparaison d'un résultat SQL, cartes de révision) : `apps/api/src/i18n.ts`, catalogue `i18n-fr.ts`, langue lue dans `x-lang` puis dans le compte.
- **Contrôle** : `npm run i18n:check` (aussi lancé par `npm test`) échoue si un texte `t()` n'a pas sa version française, ou si une variable locale nommée `t` masque la fonction.
- **Glossaire** : `content/practice/definitions.yaml` donne une courte définition (EN et FR) de chacun des 305 termes du livre. Dans les leçons, la première occurrence de chaque terme est soulignée ; le survol, le focus ou un appui ouvre une carte avec la définition, l'équivalent français et un lien vers le glossaire (`apps/web/src/lib/terms.ts`, `components/TermCard.tsx`).
- **SQL Bootcamp** : ses 61 termes SQL (WHERE, INNER JOIN, window functions, index…) sont dans `content/practice/glossary-sql.yaml`, avec leurs définitions ; un mot-clé écrit en code dans une leçon est aussi souligné.
- **Contenu des leçons, quiz et labs** : pas encore traduit ; chaque leçon reste dans sa langue d'origine (livre dbt en anglais, SQL Bootcamp en français).

## Déploiement sur un VPS (gratuit)

Une commande installe tout sur une VM Ubuntu (Oracle Cloud Always Free ARM, GCP, tout VPS) : Docker, image VS Code + dbt,
HTTPS automatique, réseau isolé des environnements, secrets. Voir le [guide pas à pas](docs/10-poc-vps-gratuit.md#105-déploiement-sur-oracle-cloud-always-free--30-minutes).

```bash
sudo bash infra/deploy/bootstrap.sh labs.votresite.com vous@votresite.com
```

## Production

`docker-compose.yml` assemble l'API, le Workspace Service (driver Docker) et le frontend servi par nginx.
Le Workspace Service a accès au socket Docker : à exécuter sur des nœuds dédiés, ou à remplacer par un driver
Kubernetes (voir [architecture §2.2](docs/02-architecture.md#22-séparation-des-responsabilités-et-sécurité)).
Variables clés : `WORKSPACE_SECRET` (obligatoire, partagé API ↔ Workspace), `COOKIE_SECURE=true` derrière HTTPS,
`WORKSPACE_SOCKET_DIR` (dossier des sockets VS Code, un sous-dossier par apprenant ; les conteneurs apprenants n'ont aucun réseau), `WORKSPACE_MEMORY`, `WORKSPACE_CPUS`, `WORKSPACE_IDLE_MINUTES`.

## Sources

Le PDF *The dbt Analytics Engineering Bible* et la présentation de référence cités dans le brief **n'étaient pas joints** :
le contenu suit le plan détaillé du brief et le guide officiel de l'examen ; la palette est centralisée dans
`apps/web/src/styles/tokens.css` pour être recalée sur la présentation. Voir [§1.5](docs/01-analyse-produit.md#15-sources-pédagogiques--point-dattention).
