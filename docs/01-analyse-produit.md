# 1. Analyse détaillée du produit

## 1.1 Vision

**LearnDBT Labs** est une plateforme d'apprentissage *pratique* de dbt et du métier d'Analytics Engineer.
Elle combine quatre univers dans un seul produit :

| Univers | Ce que la plateforme en reprend |
|---|---|
| E-learning moderne | Parcours structuré, leçons, démonstrations, quiz, progression visible partout |
| Environnement de développement | Workspace type VS Code par utilisateur, terminal Unix réel, dbt + DuckDB, Git |
| Dashboard SaaS | Indicateurs de progression, compétences, performance, recommandations |
| Plateforme de certification | Objectifs de l'examen dbt Analytics Engineer, score de préparation, examens blancs chronométrés |

Chaque écran répond à la question : **qu'est-ce que l'utilisateur apprend, où en est-il, quelle est sa prochaine étape ?**

## 1.2 Utilisateurs cibles

| Persona | Point de départ | Plan recommandé | Attente principale |
|---|---|---|---|
| Analyste data qui veut évoluer | SQL correct, peu de Git/CLI | Analytics Engineer | Devenir autonome sur un vrai projet dbt |
| Data engineer / dev | Git/CLI à l'aise, dbt nouveau | Intensive / Custom | Aller vite sur les concepts dbt avancés |
| Utilisateur dbt existant | Pratique quotidienne | Certification | Combler les lacunes, valider l'examen |
| Débutant data | Aucune base | Starter | Comprendre ELT, SQL, premiers modèles |
| Administrateur / formateur | — | — | Gérer contenus, plans, objectifs sans coder |

## 1.3 Principes structurants

1. **Apprendre en faisant** — chaque module majeur contient un lab exécuté dans un environnement réel ; la
   validation porte sur le vrai code, le DAG (manifest), les données (DuckDB) et l'historique Git.
2. **Une session de formation par utilisateur** — plan choisi, modules résolus, point de départ, rythme, date cible.
   Changer de plan archive la session sans perdre l'historique.
3. **Isolation** — l'exécution du code utilisateur est confinée dans un *Workspace Service* distinct, un conteneur
   durci par utilisateur ; le backend principal n'exécute jamais de code utilisateur.
4. **Ne jamais perdre le travail** — autosave, brouillons locaux en cas de coupure, historique de versions par fichier
   indépendant du Git pédagogique, archivage lors d'un reset.
5. **Feedback progressif** — 4 niveaux d'indices (léger → technique → explication → solution) au lieu de la
   solution immédiate ; Error Notebook pour transformer chaque erreur en révision.
6. **Contenu administrable et versionné** — le curriculum est importé depuis `content/*.yaml` puis éditable en
   base via l'admin, chaque modification conservant la version précédente.
7. **Alignement certification évolutif** — modules, labs et questions référencent des *identifiants d'objectifs*
   (`d1.1`, `d5.2`…). Quand le guide officiel évolue, on modifie les objectifs ; les liens restent valides.

## 1.4 Périmètre fonctionnel (synthèse)

| Domaine | Fonctionnalités livrées |
|---|---|
| Public | Landing, présentation des parcours, présentation certification, inscription, connexion |
| Onboarding | Point de départ (niveau, compétences acquises, objectif final), choix du plan (5 plans dont Custom), rythme et date cible, estimation de durée |
| Apprentissage | Dashboard, trajectoire en 4 phases, module (intro → cours → démo → lab → quiz → résultats), leçon 3 colonnes, notes personnelles |
| Labs | Workspace intégré (explorateur, Monaco SQL/YAML/Python, autocomplétion dbt, diagnostics YAML/Jinja), terminal réel, autosave, historique/diff/restauration, validation automatique en temps réel, indices progressifs, reset archivé |
| Évaluation | Quiz (single, multiple, vrai/faux, scénario, code), résultats détaillés, forces/faiblesses, Error Notebook avec re-tentative |
| Certification | Score de préparation multi-critères, statut (Not Ready → Ready), progression par domaine, examens blancs (mode entraînement / examen chronométré), comparaison, points faibles, recommandations, date cible |
| Capstone | Projet complet en 13 milestones validées séquentiellement |
| Profil | Compétences, évolution des scores, notes, achievements, activité, sessions |
| Administration | Statistiques, CRUD versionné des plans, modules, leçons, labs, quiz, questions, examens blancs, domaines, objectifs, compétences ; gestion des utilisateurs et rôles |

## 1.5 Sources pédagogiques — point d'attention

Deux documents de référence étaient annoncés : le PDF **« The dbt Analytics Engineering Bible »** et la
**présentation de référence**. **Aucun des deux n'était joint** à la demande (seuls les deux prompts Markdown l'étaient).

- Le curriculum a donc été construit à partir du **plan détaillé fourni dans le prompt** (qui reprend la table des
  matières du PDF) et du **guide officiel de l'examen dbt Analytics Engineer** (8 domaines).
  Chaque module porte un champ `pdf_chapters` avec le titre des chapitres correspondants ; il suffira d'y ajouter
  les numéros de pages et d'enrichir les leçons dès que le PDF sera disponible (via l'admin ou les YAML).
- La direction artistique s'appuie sur les **consignes de design écrites** (hiérarchie, trajectoire, phases, statuts,
  chiffres mis en avant). La palette est centralisée dans `apps/web/src/styles/tokens.css` pour être recalée sur
  les couleurs exactes de la présentation dès réception.

## 1.6 Indicateurs de succès du produit

| Indicateur | Mesure dans la plateforme |
|---|---|
| Engagement | Jours actifs (heartbeats), temps d'apprentissage, dernière activité |
| Progression | % d'items complétés par module / phase / plan |
| Maîtrise | Mastery par compétence (60 % précision quiz + 40 % labs) |
| Préparation | Readiness score et statut, résultats des examens blancs par domaine |
| Qualité du contenu | Questions les plus échouées (dashboard admin), tentatives par étape de lab |
