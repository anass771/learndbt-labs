# 5. Structure complète des parcours de formation

Source : `content/modules/*.yaml` (22 modules · 39 leçons · 20 labs · 110 questions). Les chapitres listés
correspondent à la table des matières du PDF *The dbt Analytics Engineering Bible* telle que décrite dans le
brief (le PDF lui-même n'a pas été fourni — voir §1.5).

Chaque module suit la même architecture : **1. Introduction** (objectifs, prérequis, compétences, durée) →
**2. Cours** → **3. Démonstration** → **4. Lab pratique** → **5. Quiz** → **6. Résultats**.

## PHASE 01 · FUNDAMENTALS — *Les bases nécessaires avant de commencer dbt*

| # | Module | Leçons | Lab |
|---|---|---|---|
| 01 | The Data World & the Analytics Engineer | Du brut à l'insight (rôles, ETL vs ELT, place de dbt) · Démo : tour d'un projet dbt | — |
| 02 | Unix & the Command Line | Commandes essentielles · Démo : pipes & redirections | Organiser un dossier projet en ligne de commande |
| 03 | Git & GitHub | Commits, branches, workflow PR · Démo : conflit de merge | Premiers commits, branche feature, merge |
| 04 | SQL — Fundamentals to Advanced | Select / filtres / jointures · CTE & window functions · Démo DuckDB | 3 analyses métier (jointure, CTE, `row_number`) |
| 05 | YAML, Jinja & Python essentials | YAML en 15 min · Templating Jinja · Python pour dbt | Pivot généré par une boucle Jinja |

## PHASE 02 · BUILD WITH DBT — *Construction des projets, modèles et dépendances*

| # | Module | Leçons | Lab |
|---|---|---|---|
| 06 | dbt Setup & First Project | Installation, `profiles.yml`, `dbt_project.yml` · Démo `dbt run` | `dbt debug` + premier modèle |
| 07 | Models, Sources & the DAG | Sources & staging · `ref()` et DAG · Démo raw → mart | Couche staging + `fct_orders` |
| 08 | Materializations | Les 5 matérialisations, précédence des configs | Views / tables / ephemeral par couche |
| 09 | Modularity, DRY & Refactoring | Couches et DRY · Démo refactoring + audit | Refactoriser une requête legacy (équivalence prouvée) |
| 10 | Configuration, Variables & Environments | Configs, `var()`, `target`, `env_var()` | Modèle paramétré, `--vars`, build en prod |
| 11 | Jinja, Macros & Packages | Macros, contexte Jinja, packages / `dbt deps` | Macro `cents_to_euros` réutilisée |
| 12 | Seeds, Analyses & Snapshots | Seeds & analyses · Snapshots SCD2 | Seed + snapshot `check` + capture d'un changement |
| 13 | Incremental Models & Microbatch | `is_incremental()`, stratégies · Microbatch | Table de paiements incrémentale |
| 14 | Python Models | Modèles Python en pratique | Segmentation clients en Python |
| 15 | dbt Commands & Node Selection | Commandes et sélecteurs (+, @, tags, state) | Tags + `+fct_orders` |

## PHASE 03 · ADVANCED ENGINEERING — *Tests, gouvernance et documentation*

| # | Module | Leçons | Lab |
|---|---|---|---|
| 16 | Data Tests & Unit Tests | Tests génériques/singuliers/custom, sévérité · Unit tests | Tests génériques, singulier, unit test, `dbt build` vert |
| 17 | Governance: Contracts, Versions, Access & Mesh | Contrats & contraintes · Versions, access, groups, Mesh | Contrat appliqué + groupe et accès privé |
| 18 | Documentation, Freshness & Exposures | Descriptions, doc blocks, `dbt docs`, catalog, freshness, exposures | Doc block, exposure, `docs generate` |

## PHASE 04 · PRODUCTION & CERTIFICATION — *CI/CD, debugging, production et certification*

| # | Module | Leçons | Lab |
|---|---|---|---|
| 19 | Debugging & Error Analysis | Méthode : classer, lire, reproduire | Réparer un pipeline (YAML + Jinja + base de données) |
| 20 | Production: Artifacts, State, Defer, Retry & CI/CD | Artifacts & state · Environnements, jobs, CI/CD | Slim CI : `state:modified+`, `--defer`, `dbt retry` |
| 21 | Capstone — Northwind Analytics | Le brief | **13 milestones** : setup → sources → staging → seeds → intermediate/marts → tests → snapshots → incremental → Python → documentation → gouvernance → CI/CD → release `v1.0.0` |
| 22 | Certification Preparation | Stratégie d'examen · Cheat sheet | — (quiz d'échauffement + examens blancs) |

## Plans de formation

| Plan | Modules | Rythme | Usage |
|---|---|---|---|
| **Starter** | 01 → 08 | ~3 h/sem | Découvrir dbt et les fondamentaux |
| **Analytics Engineer** | 01 → 22 | ~6 h/sem | Parcours professionnel complet |
| **Certification** | 06 → 20 + 22 | ~8 h/sem | Centré sur les domaines de l'examen |
| **Intensive** | 01 → 22 | ~15 h/sem | Bootcamp accéléré |
| **Custom** | au choix | libre | Sélection module par module |

## Jeu de données des labs

« Northwind Coffee » (fictif, généré de façon déterministe par `scripts/generate_raw_data.py`) : 60 clients
(avec emails en majuscules et pays manquants volontaires), 250 commandes, 490 lignes, 245 paiements (dont
paiements fractionnés), 12 produits, 4 boutiques. Chaque lab dispose de son propre dossier, projet dbt et bases
`northwind_dev.duckdb` / `northwind_prod.duckdb`.
