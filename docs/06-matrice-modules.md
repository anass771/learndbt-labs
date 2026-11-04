# 6. Matrice Module → Chapitres → Compétences → Labs → Quiz → Objectifs de certification

> Fichier **généré** par `npm run matrix` à partir de `content/`. Ne pas éditer à la main.
> Guide de certification de référence : version `2025.1`.


## PHASE 01 · FUNDAMENTALS

| Module | Chapitres du PDF | Compétences | Labs | Quiz | Objectifs de certification |
|---|---|---|---|---|---|
| **01 · The Data World & the Analytics Engineer** | The world of data<br>The Analytics Engineer role<br>ELT and the place of dbt | Data & ELT foundations, dbt Fundamentals | — | 4 questions (single, true_false, multiple, scenario) · seuil 70% | `d1.3` Conceptualize modularity and DRY principles |
| **02 · Unix & the Command Line** | Unix basics and the command line | Unix & CLI | **Organise a messy project folder** (3 étapes, 8 vérifications) | 4 questions (single, code, true_false) · seuil 70% | — (fondamentaux) |
| **03 · Git & GitHub** | Git and GitHub | Git & GitHub | **Your first commits and a feature branch** (3 étapes, 7 vérifications) | 4 questions (single, multiple, scenario, true_false) · seuil 70% | `d4.3` Configure environments, targets and jobs<br>`d8.3` Implement slim CI and production deployment strategies |
| **04 · SQL — from Fundamentals to Advanced** | SQL fundamentals<br>Advanced SQL | SQL | **Answer business questions with SQL** (3 étapes, 6 vérifications) | 5 questions (single, code, scenario, true_false) · seuil 70% | `d1.3` Conceptualize modularity and DRY principles |
| **05 · YAML, Jinja & Python essentials** | YAML<br>Jinja<br>Python basics | YAML, Jinja & Macros, Python essentials | **Generate SQL with a Jinja loop** (2 étapes, 5 vérifications) | 4 questions (single, code, true_false) · seuil 70% | `d1.4` Use dbt Packages and write reusable Jinja macros<br>`d3.3` Troubleshoot YAML and Jinja compilation errors |

## PHASE 02 · BUILD WITH DBT

| Module | Chapitres du PDF | Compétences | Labs | Quiz | Objectifs de certification |
|---|---|---|---|---|---|
| **06 · dbt Setup & Your First Project** | Installing and configuring dbt<br>Creating a first dbt project<br>dbt project structure | dbt Fundamentals, Configuration & environments | **Connect and run your first model** (2 étapes, 3 vérifications) | 4 questions (single, multiple, true_false) · seuil 70% | `d1.7` Run dbt commands and use node selection syntax<br>`d4.3` Configure environments, targets and jobs |
| **07 · Models, Sources & the DAG** | Models<br>Sources<br>ref()<br>The DAG and dependencies | Models & DAG, Sources | **Build your first staging layer** (3 étapes, 7 vérifications) | 5 questions (single, multiple, scenario, code, true_false) · seuil 70% | `d1.1` Identify and verify raw object dependencies (sources)<br>`d1.5` Use ref() and source() to build the DAG<br>`d1.3` Conceptualize modularity and DRY principles |
| **08 · Materializations** | Materializations | Materializations, Configuration & environments | **Configure materializations per layer** (2 étapes, 5 vérifications) | 4 questions (single, scenario, true_false) · seuil 70% | `d1.2` Understand core dbt materializations and when to use them |
| **09 · Modularity, DRY & Refactoring** | Modularity and DRY principles<br>Refactoring | Modularity & refactoring, Models & DAG | **Refactor a legacy query** (3 étapes, 5 vérifications) | 3 questions (single, scenario, true_false) · seuil 70% | `d1.3` Conceptualize modularity and DRY principles<br>`d1.5` Use ref() and source() to build the DAG |
| **10 · Configuration, Variables & Environments** | dbt configuration<br>Variables and environments | Configuration & environments | **Variables and environment-aware models** (3 étapes, 5 vérifications) | 4 questions (single, scenario, true_false) · seuil 70% | `d4.3` Configure environments, targets and jobs<br>`d1.7` Run dbt commands and use node selection syntax |
| **11 · Jinja, Macros & Packages** | Macros and packages<br>Jinja | Jinja & Macros, Packages | **Write and use your first macro** (2 étapes, 4 vérifications) | 4 questions (single, code, true_false, scenario) · seuil 70% | `d1.4` Use dbt Packages and write reusable Jinja macros<br>`d3.3` Troubleshoot YAML and Jinja compilation errors |
| **12 · Seeds, Analyses & Snapshots** | Seeds<br>Analyses<br>Snapshots | Seeds, analyses & snapshots | **Reference data and order history** (3 étapes, 4 vérifications) | 4 questions (single, scenario, true_false) · seuil 70% | `d1.6` Build incremental models, snapshots, seeds and Python models |
| **13 · Incremental Models & Microbatch** | Incremental models<br>Microbatch | Incremental & microbatch, Materializations | **Build an incremental payments table** (2 étapes, 5 vérifications) | 4 questions (single, scenario) · seuil 70% | `d1.2` Understand core dbt materializations and when to use them<br>`d1.6` Build incremental models, snapshots, seeds and Python models |
| **14 · Python Models** | Python models | Python models, Python essentials | **Segment customers with Python** (1 étapes, 2 vérifications) | 3 questions (multiple, single, true_false) · seuil 70% | `d1.6` Build incremental models, snapshots, seeds and Python models |
| **15 · dbt Commands & Node Selection** | dbt commands<br>Node selection | Commands & node selection | **Select exactly what you need** (2 étapes, 2 vérifications) | 4 questions (single, scenario) · seuil 70% | `d1.7` Run dbt commands and use node selection syntax |

## PHASE 03 · ADVANCED ENGINEERING

| Module | Chapitres du PDF | Compétences | Labs | Quiz | Objectifs de certification |
|---|---|---|---|---|---|
| **16 · Data Tests & Unit Tests** | Data tests<br>Unit tests | Testing | **Make the orders pipeline trustworthy** (3 étapes, 6 vérifications) | 5 questions (single, multiple, scenario) · seuil 70% | `d5.1` Use generic, singular and custom generic data tests<br>`d5.2` Write unit tests for model logic<br>`d5.3` Configure test severity, thresholds and store_failures<br>`d5.4` Test sources and check source freshness |
| **17 · Governance: Contracts, Versions, Access & Mesh** | Model contracts<br>Constraints<br>Model versions<br>Access and groups<br>dbt Mesh | Governance & Mesh | **Publish a governed customer dimension** (2 étapes, 4 vérifications) | 4 questions (single, scenario) · seuil 70% | `d2.1` Add model contracts and constraints<br>`d2.2` Create and manage model versions<br>`d2.3` Configure model access and groups<br>`d7.3` Use cross-project references (dbt Mesh) |
| **18 · Documentation, Freshness & Exposures** | Documentation<br>dbt docs<br>Catalog<br>Source freshness<br>Exposures | Documentation, Sources | **Document and expose the orders mart** (3 étapes, 4 vérifications) | 4 questions (single, multiple, true_false) · seuil 70% | `d6.1` Document models, columns and sources in YAML and doc blocks<br>`d6.2` Generate and navigate dbt docs, lineage and catalog<br>`d7.1` Implement exposures<br>`d7.2` Configure source freshness<br>`d5.4` Test sources and check source freshness |

## PHASE 04 · PRODUCTION & CERTIFICATION

| Module | Chapitres du PDF | Compétences | Labs | Quiz | Objectifs de certification |
|---|---|---|---|---|---|
| **19 · Debugging & Error Analysis** | Debugging<br>Error analysis | Debugging | **Fix the broken pipeline** (3 étapes, 4 vérifications) | 4 questions (single, scenario) · seuil 70% | `d3.1` Understand logged error messages and compiled code<br>`d3.2` Troubleshoot using compiled SQL in the target folder<br>`d3.3` Troubleshoot YAML and Jinja compilation errors<br>`d3.4` Distinguish database errors from dbt errors |
| **20 · Production: Artifacts, State, Defer, Retry & CI/CD** | Pipelines<br>Failure management<br>Artifacts<br>State<br>Defer<br>dbt retry<br>Environments<br>Jobs<br>CI/CD | Artifacts, state & defer, Jobs & CI/CD | **Slim CI with state and defer** (3 étapes, 5 vérifications) | 5 questions (single, scenario, true_false) · seuil 70% | `d4.1` Troubleshoot and fix pipeline / DAG failure points<br>`d4.2` Use dbt retry and understand run results<br>`d4.3` Configure environments, targets and jobs<br>`d8.1` Understand artifacts: manifest.json, run_results.json, catalog.json<br>`d8.2` Use state:modified selection and --defer in CI<br>`d8.3` Implement slim CI and production deployment strategies |
| **21 · Capstone Project — Northwind Analytics** | Capstone Project | Sources, Models & DAG, Testing, Seeds, analyses & snapshots, Incremental & microbatch, Python models, Documentation, Governance & Mesh, Jobs & CI/CD, Git & GitHub | **Northwind Analytics — Capstone** (13 milestones, 37 vérifications) | — (validation par milestones) | `d1.1` Identify and verify raw object dependencies (sources)<br>`d1.2` Understand core dbt materializations and when to use them<br>`d1.5` Use ref() and source() to build the DAG<br>`d1.6` Build incremental models, snapshots, seeds and Python models<br>`d2.1` Add model contracts and constraints<br>`d5.1` Use generic, singular and custom generic data tests<br>`d6.1` Document models, columns and sources in YAML and doc blocks<br>`d8.3` Implement slim CI and production deployment strategies |
| **22 · Certification Preparation** | Exam preparation strategy<br>Certification-style questions<br>Cheat sheets | Commands & node selection, Testing, Artifacts, state & defer, Governance & Mesh, Debugging | — | 4 questions (single, scenario) · seuil 75% | `d1.7` Run dbt commands and use node selection syntax<br>`d2.1` Add model contracts and constraints<br>`d3.1` Understand logged error messages and compiled code<br>`d4.2` Use dbt retry and understand run results<br>`d5.3` Configure test severity, thresholds and store_failures<br>`d8.2` Use state:modified selection and --defer in CI |

## Couverture des objectifs de certification

| Domaine | Objectif | Modules | Questions (quiz + banque) |
|---|---|---|---|
| 01 Developing dbt models (25%) | `d1.1` Identify and verify raw object dependencies (sources) | 07, 21 | 2 |
| 01 Developing dbt models (25%) | `d1.2` Understand core dbt materializations and when to use them | 08, 13, 21 | 3 |
| 01 Developing dbt models (25%) | `d1.3` Conceptualize modularity and DRY principles | 01, 04, 07, 09 | 6 |
| 01 Developing dbt models (25%) | `d1.4` Use dbt Packages and write reusable Jinja macros | 05, 11 | 4 |
| 01 Developing dbt models (25%) | `d1.5` Use ref() and source() to build the DAG | 07, 09, 21 | 2 |
| 01 Developing dbt models (25%) | `d1.6` Build incremental models, snapshots, seeds and Python models | 12, 13, 14, 21 | 11 |
| 01 Developing dbt models (25%) | `d1.7` Run dbt commands and use node selection syntax | 06, 10, 15, 22 | 8 |
| 02 Understanding dbt model governance (10%) | `d2.1` Add model contracts and constraints | 17, 21, 22 | 3 |
| 02 Understanding dbt model governance (10%) | `d2.2` Create and manage model versions | 17 | 2 |
| 02 Understanding dbt model governance (10%) | `d2.3` Configure model access and groups | 17 | 4 |
| 03 Debugging data modeling errors (15%) | `d3.1` Understand logged error messages and compiled code | 19, 22 | 4 |
| 03 Debugging data modeling errors (15%) | `d3.2` Troubleshoot using compiled SQL in the target folder | 19 | 2 |
| 03 Debugging data modeling errors (15%) | `d3.3` Troubleshoot YAML and Jinja compilation errors | 05, 11, 19 | 5 |
| 03 Debugging data modeling errors (15%) | `d3.4` Distinguish database errors from dbt errors | 19 | 1 |
| 04 Managing data pipelines (15%) | `d4.1` Troubleshoot and fix pipeline / DAG failure points | 20 | 3 |
| 04 Managing data pipelines (15%) | `d4.2` Use dbt retry and understand run results | 20, 22 | 3 |
| 04 Managing data pipelines (15%) | `d4.3` Configure environments, targets and jobs | 03, 06, 10, 20 | 7 |
| 05 Implementing dbt tests (15%) | `d5.1` Use generic, singular and custom generic data tests | 16, 21 | 3 |
| 05 Implementing dbt tests (15%) | `d5.2` Write unit tests for model logic | 16 | 2 |
| 05 Implementing dbt tests (15%) | `d5.3` Configure test severity, thresholds and store_failures | 16, 22 | 3 |
| 05 Implementing dbt tests (15%) | `d5.4` Test sources and check source freshness | 16, 18 | 2 |
| 06 Creating and maintaining dbt documentation (8%) | `d6.1` Document models, columns and sources in YAML and doc blocks | 18, 21 | 1 |
| 06 Creating and maintaining dbt documentation (8%) | `d6.2` Generate and navigate dbt docs, lineage and catalog | 18 | 2 |
| 07 Implementing and maintaining external dependencies (6%) | `d7.1` Implement exposures | 18 | 2 |
| 07 Implementing and maintaining external dependencies (6%) | `d7.2` Configure source freshness | 18 | 2 |
| 07 Implementing and maintaining external dependencies (6%) | `d7.3` Use cross-project references (dbt Mesh) | 17 | 2 |
| 08 Leveraging the dbt state (6%) | `d8.1` Understand artifacts: manifest.json, run_results.json, catalog.json | 20 | 5 |
| 08 Leveraging the dbt state (6%) | `d8.2` Use state:modified selection and --defer in CI | 20, 22 | 5 |
| 08 Leveraging the dbt state (6%) | `d8.3` Implement slim CI and production deployment strategies | 03, 20, 21 | 2 |

**Totaux** — 22 modules · 39 leçons · 20 labs · 110 questions (24 dans la banque certification).
