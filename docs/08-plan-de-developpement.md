# 8. Plan de développement par étapes

Légende : ✅ livré dans ce dépôt · 🔜 prochaine itération recommandée.

## Phase 1 — Product & Architecture ✅
- Analyse produit, architecture, modèle de données, pages (docs 01 à 04).
- Curriculum complet en YAML (22 modules, 4 phases), matrice générée (doc 06).
- 🔜 Intégrer le PDF : numéros de pages, enrichissement des leçons, nouveaux exemples.

## Phase 2 — Design System ✅
- Tokens clair/sombre, typographie (eyebrow, title, metric), composants, layouts dashboard / leçon / lab.
- 🔜 Recaler la palette sur la présentation de référence dès réception (un seul fichier : `tokens.css`).

## Phase 3 — Core Platform ✅
- Authentification (scrypt, sessions hachées, CSRF), rôles, onboarding, 5 plans dont Custom, sessions de formation, progression.
- 🔜 SSO (OIDC/Azure AD pour un déploiement entreprise), réinitialisation de mot de passe par email, migration PostgreSQL.

## Phase 4 — Learning Experience ✅
- Modules (structure 1-6), leçons Markdown, notes, quiz 5 types, résultats, Error Notebook, achievements, recommandations.
- 🔜 Leçons vidéo optionnelles, schémas de DAG interactifs, répétition espacée sur l'Error Notebook.

## Phase 5 — Labs ✅
- Workspace Service isolé (driver Docker durci + driver local de dev), terminal réel, Monaco, autosave, gestion des conflits, historique/diff/restauration, reset archivé.
- Moteur de validation (14 types de checks), indices progressifs, 19 labs + capstone, **test e2e qui résout chaque lab**.
- 🔜 Driver Kubernetes, quotas par organisation, `dbt deps` via proxy de packages, cible PostgreSQL dans l'image.

## Phase 6 — Certification ✅
- Domaines/objectifs versionnés, readiness score, statut, progression par domaine, examens blancs (entraînement / examen, chrono, drapeaux, autosave, soumission auto), comparaison, recommandations, date cible.
- 🔜 Enrichir la banque (objectif : ≥ 15 questions par domaine), questions de type *matching* et *fill-in-the-blank*.

## Phase 7 — Capstone ✅
- Projet Northwind en 13 milestones validées séquentiellement (Git, sources, staging, seeds, marts, tests, snapshots, incrémental, Python, docs, contrat, CI, release).

## Qualité et tests

| Suite | Commande | Couverture |
|---|---|---|
| API | `npm test -w apps/api` | Validité du contenu, mélange des options, auth, CSRF, sessions/plans, dashboard, progression, notation, Error Notebook, examen blanc, isolation entre utilisateurs, admin + versioning |
| Workspace (unitaires) | `npm test -w services/workspace` | Confinement des chemins (y compris symlinks), historique (dédup, fusion, capture terminal), jetons, helpers du validateur |
| Labs e2e | `WORKSPACE_LOCAL_PATH=<venv>/bin npm run test:e2e -w services/workspace` | 20/20 labs résolus avec un vrai dbt + DuckDB |
| Typage | `npm run typecheck` | 3 paquets TypeScript stricts |

Chaque fonctionnalité a été développée selon la boucle : approche → implémentation → test des cas principaux →
non-régression (les trois suites ci-dessus).
