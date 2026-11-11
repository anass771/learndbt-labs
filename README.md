# LearnDBT Labs

Plateforme de formation **pratique** à dbt et au métier d'Analytics Engineer : parcours personnalisés, VS Code
intégré, terminal Unix réel isolé par utilisateur, labs validés automatiquement, quiz, Error Notebook,
Certification Center et examens blancs alignés sur l'examen **dbt Analytics Engineer**.

> 22 modules · 4 phases · 39 leçons · 19 labs + un capstone en 13 milestones · 110 questions · 3 examens blancs · 8 domaines de certification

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
python3 -m venv .venv && .venv/bin/pip install "dbt-core>=1.10,<2" "dbt-duckdb>=1.10,<2" pandas
```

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

- `npm test` : API (14 tests : contenu, auth, CSRF, sessions, progression, notation, Error Notebook, examen blanc, isolation des utilisateurs, admin versionné) et Workspace Service (10 tests : confinement des chemins, historique, jetons, validateur).
- `test:e2e` : provisionne **chaque lab**, vérifie qu'il échoue avant tout travail, applique une solution de référence et vérifie que toutes les étapes passent avec un vrai dbt + DuckDB (**20/20**).

## Contenu

Le curriculum vit dans `content/` (YAML relu en revue de code) et est importé au premier démarrage. Ensuite,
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
`WORKSPACE_NETWORK` (défaut `none`), `WORKSPACE_MEMORY`, `WORKSPACE_CPUS`, `WORKSPACE_IDLE_MINUTES`.

## Sources

Le PDF *The dbt Analytics Engineering Bible* et la présentation de référence cités dans le brief **n'étaient pas joints** :
le contenu suit le plan détaillé du brief et le guide officiel de l'examen ; la palette est centralisée dans
`apps/web/src/styles/tokens.css` pour être recalée sur la présentation. Voir [§1.5](docs/01-analyse-produit.md#15-sources-pédagogiques--point-dattention).
