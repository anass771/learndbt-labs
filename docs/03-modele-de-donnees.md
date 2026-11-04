# 3. Modèle de données

Schéma complet : [`apps/api/src/schema.sql`](../apps/api/src/schema.sql) (SQLite, SQL portable vers PostgreSQL).
Les contenus utilisent des **identifiants texte stables** (`m07-models-sources-dag`, `lab-testing`, `d5.2`…) ; les
données utilisateur des identifiants numériques.

## 3.1 Diagramme

```mermaid
erDiagram
  USERS ||--o{ LEARNING_SESSIONS : "suit"
  TRAINING_PLANS ||--o{ PLAN_MODULES : "contient"
  MODULES ||--o{ PLAN_MODULES : ""
  TRAINING_PLANS ||--o{ LEARNING_SESSIONS : ""
  MODULES ||--o{ LESSONS : ""
  MODULES ||--o{ LABS : ""
  MODULES ||--o| QUIZZES : ""
  QUIZZES ||--o{ QUESTIONS : ""
  SKILLS ||--o{ MODULE_SKILLS : ""
  SKILLS ||--o{ LAB_SKILLS : ""
  SKILLS ||--o{ QUESTION_SKILLS : ""
  CERT_DOMAINS ||--o{ CERT_OBJECTIVES : ""
  CERT_OBJECTIVES ||--o{ MODULE_OBJECTIVES : ""
  CERT_OBJECTIVES ||--o{ QUESTION_OBJECTIVES : ""
  USERS ||--o| WORKSPACES : "possède"
  USERS ||--o{ LAB_SESSIONS : ""
  LABS ||--o{ LAB_SESSIONS : ""
  USERS ||--o{ USER_PROGRESS : ""
  USERS ||--o{ QUIZ_ATTEMPTS : ""
  QUIZZES ||--o{ QUIZ_ATTEMPTS : ""
  USERS ||--o{ ANSWERS : "quiz results"
  QUESTIONS ||--o{ ANSWERS : ""
  MOCK_EXAMS ||--o{ MOCK_ATTEMPTS : ""
  USERS ||--o{ MOCK_ATTEMPTS : ""
  USERS ||--o{ ERROR_NOTEBOOK : ""
  QUESTIONS ||--o{ ERROR_NOTEBOOK : ""
  USERS ||--o{ USER_ACHIEVEMENTS : ""
  ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : ""
  USERS ||--o{ NOTES : ""
  USERS ||--o{ ACTIVITY : ""
```

## 3.2 Correspondance avec les entités demandées

| Entité demandée | Table(s) | Points clés |
|---|---|---|
| Users | `users`, `auth_sessions` | rôle, préférences JSON, sessions hachées |
| Training Plans | `training_plans`, `plan_modules` | ordre des modules, plan *custom* |
| Learning Sessions | `learning_sessions` | plan, liste de modules résolue, point de départ (niveau, compétences, objectif), rythme, date cible, statut active/archived |
| Modules | `modules` (+ `module_skills`, `module_objectives`) | phase, ordre, niveau, durée, prérequis et chapitres PDF (JSON), statut publié/brouillon, version |
| Lessons | `lessons` | Markdown, type cours/démo, version |
| Labs | `labs` (+ `lab_skills`) | JSON : contexte, objectif, setup, étapes, checks, indices ; version |
| Lab Sessions | `lab_sessions` | état par étape (résultats des checks), indices révélés, tentatives, version du lab |
| Workspaces | `workspaces` | 1 workspace par utilisateur, driver, dernière activité |
| Workspace Files | *Workspace Service* — système de fichiers `home/` | volume persistant monté dans le sandbox |
| Workspace Versions | *Workspace Service* — `meta/history.sqlite` + `meta/blobs/` | versions par fichier, contenu adressé par hash |
| Quizzes / Questions | `quizzes`, `questions` (+ `question_skills`, `question_objectives`) | quiz de module ou banque certification ; type, options, réponses, explication |
| Quiz Attempts | `quiz_attempts` | date, module, nb questions, score, %, réussite, durée |
| Quiz Results | `answers` | une ligne par question répondue (quiz **et** examens blancs) : réponse donnée, correcte ou non |
| Mock Exams / Attempts | `mock_exams`, `mock_attempts` | mode, questions tirées, réponses en cours, drapeaux, échéance, scores par domaine |
| Skills | `skills` | taxonomie de 24 compétences |
| Certification Objectives | `cert_domains`, `cert_objectives` | poids des domaines, `guide_version` |
| User Progress | `user_progress` | statut des leçons (et extensible à d'autres items) |
| Error Notebook | `error_notebook` | question, dernière réponse donnée, occurrences, première/dernière date, résolution, note |
| Achievements | `achievements`, `user_achievements` | règles JSON évaluées après chaque événement |
| *(complément)* | `notes`, `activity`, `content_versions` | notes personnelles, temps et régularité, versioning des contenus |

## 3.3 Questions métier → requêtes

| Question | Source |
|---|---|
| Quel parcours suit cet utilisateur ? | `learning_sessions` (status = active) ⨝ `training_plans` |
| Quel est son dernier lab ? | `lab_sessions` ORDER BY id DESC |
| Quels fichiers a-t-il modifiés ? | Workspace Service `GET /history` (changements récents, source editor/terminal/restore) |
| Quels sujets maîtrise-t-il / doit-il réviser ? | `answers` (dernière réponse par question) ⨝ `question_skills` + `lab_sessions` ⨝ `lab_skills` → mastery par compétence |
| Quelles erreurs reviennent ? | `error_notebook` (occurrences, resolved_at) agrégé par compétence |
| Quelle évolution depuis le début ? | `quiz_attempts` par jour, `mock_attempts` successifs (comparaison par domaine), `activity` |

## 3.4 Calculs dérivés (services/analytics.ts)

- **Progression d'un module** = items complétés / items (leçons + labs + quiz réussi).
- **Statuts** : `completed` (100 %), `in_progress` (au moins un item commencé), `locked` (un prérequis du plan non terminé — verrou *souple* : le module reste consultable), `available` (= *Upcoming*).
- **Mastery d'une compétence** = 60 % précision (dernière réponse à chaque question liée) + 40 % labs complétés ; `null` sans donnée.
- **Readiness score** = 25 % formation (modules certifiants) + 25 % quiz (meilleur score par quiz) + 15 % labs + 30 % examens blancs (meilleur des 3 derniers, ×0,85 en mode entraînement) + 5 % régularité (jours actifs sur 14 j).
  Statuts : < 35 *Not Ready* · < 60 *Developing* · < 80 *Almost Ready* · ≥ 80 *Ready for Certification*.
- **Progression par domaine** = 50 % complétion des modules liés aux objectifs du domaine + 50 % précision sur les questions du domaine.
- **Composition d'un examen blanc** : tirage déterministe (graine = examen × utilisateur × n° de tentative) proportionnel au poids des domaines, sans doublon.
