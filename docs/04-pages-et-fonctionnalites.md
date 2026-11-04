# 4. Pages et fonctionnalités

| Espace | Page | Route | Fonctionnalités |
|---|---|---|---|
| Public | Landing | `/` | Proposition de valeur, aperçu du workspace, chiffres clés, trajectoire en 4 phases, piliers produit |
| Public | Parcours | `/paths` | 5 plans (rythme, heures/semaine, nb modules), curriculum complet par phase |
| Public | Certification | `/certification` | Statuts de préparation, 8 domaines et objectifs avec poids |
| Public | Login / Registration | `/login`, `/register` | Validation, erreurs accessibles, redirection post-login |
| Utilisateur | Onboarding | `/onboarding` | « Voici votre point de départ » : niveau, compétences acquises, objectif final, plan (Custom = choix des modules), heures/semaine, date cible, estimation durée/fin |
| Utilisateur | Dashboard | `/app` | Header (Welcome back, % du parcours, next milestone, readiness), **Next step** mis en avant, progression (modules, labs, quiz, temps, dernière activité), trajectoire, performance, session courante, quick actions, compétences, readiness, recommandations, achievements |
| Utilisateur | My Learning Plan | `/app/plan` | Métrique globale, temps restant, date cible, phases numérotées (titre fort, description, progression, compétences), modules avec statut (✓ → ○ 🔒) |
| Utilisateur | Course / Module | `/app/modules/:id` | Structure 1-6 : introduction (objectifs), cours & démo, lab, quiz & résultats ; compétences, objectifs de certification, prérequis, chapitres PDF |
| Utilisateur | Lesson | `/app/lessons/:id` | 3 colonnes : sommaire du module (leçons, labs, quiz) · contenu (Markdown, code coloré, callouts Best practice / Common mistake / Certification focus) · objectifs, lien lab, objectifs certif, notes autosauvées |
| Utilisateur | Lab | `/app/labs/:id` | Header (titre, progression x/y, reset), instructions par étape, validation temps réel ✓ ✗ ○ avec messages, indices 4 niveaux, notes ; workspace intégré à droite |
| Utilisateur | Integrated VS Code Workspace | `/app/workspace` | Explorateur (créer, renommer F2/double-clic, supprimer), onglets, Monaco (SQL/YAML/Python/MD, autocomplétion dbt, diagnostics YAML & Jinja), terminal réel redimensionnable, historique/diff/restauration, barre d'état (session, sauvegarde, environnement, problèmes) |
| Utilisateur | Quiz | `/app/quiz/:id` | Questions single / multiple / vrai-faux / scénario / code, barre de progression collante |
| Utilisateur | Quiz Results | `/app/quiz-results/:id` | Score en anneau, verdict, x/y, comparaison tentative précédente, forces / points à améliorer, revue des erreurs avec explications, recommandation suivante |
| Utilisateur | Error Notebook | `/app/errors` | À revoir / résolues, filtre par compétence, re-tentative, note personnelle, erreurs fréquentes |
| Utilisateur | Certification Center | `/app/certification` | Score et statut sur 4 niveaux, composition du score, date cible (J-x), progression par domaine (dépliable), résultats des examens blancs, trajectoire, points faibles, recommandations |
| Utilisateur | Mock Exams | `/app/mock-exams` (+ `/attempt/:id`, `/results/:id`) | Mode entraînement / examen, chronomètre, navigation par grille, drapeaux, sauvegarde auto des réponses, soumission auto à l'échéance ; résultats détaillés, analyse par domaine, comparaison |
| Utilisateur | Labs | `/app/labs` | Catalogue des labs avec statut, difficulté, durée |
| Utilisateur | Profile | `/app/profile` | Compétences, évolution des scores, notes, achievements, activité, sessions |
| Utilisateur | Settings | `/app/settings` | Nom, thème (système/clair/sombre), changement de plan, mot de passe |
| Admin | Admin Dashboard | `/admin` | Utilisateurs, actifs 7 j, labs complétés, score moyen, sessions par plan, questions les plus difficiles, derniers changements |
| Admin | Training Plans / Modules / Lessons / Labs / Quizzes / Questions / Mock exams / Domains / Certification Objectives / Skills | `/admin/:entity[/:id]` | Liste + recherche + filtre, formulaire généré (texte, Markdown avec aperçu, JSON, sélecteurs de références, relations multiples), **historique des versions et restauration** |
| Admin | Users Management | `/admin/users` | Plan, leçons, labs, score moyen, dernière activité, changement de rôle |

## Fonctionnalités transverses

- **Progression visible partout** : barre latérale (plan + %), fil d'Ariane, statuts homogènes (Completed / In progress / Upcoming / Locked).
- **Temps d'apprentissage** : heartbeat par minute de page visible (leçons, labs, quiz, examens).
- **Achievements** : 8 badges évalués après chaque événement significatif.
- **Thème clair / sombre** : préférence système ou forcée ; le workspace reste toujours sombre.
