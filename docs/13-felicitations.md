# 13. Félicitations : feu d'artifice sur la page

Quand un apprenant termine quelque chose, la page affiche un **feu d'artifice tout autour de l'écran** et, au centre,
une **phrase de félicitations** dans sa langue (FR/EN, celle choisie dans *Settings*). Chaque étape n'est fêtée
**qu'une seule fois** (table `celebrations`).

| Événement | Niveau | Exemple de message | Fermeture |
|---|---|---|---|
| Leçon terminée | 1 · court (≈ 2 s, 7 fusées) | « Leçon terminée · Une de plus ! — « Essential shell commands » — 1/2 leçons du module » | automatique après 3 s |
| Lab terminé | 2 | « Lab terminé, bravo Sara ! — Du premier coup, sans aucun indice. Impressionnant ! » + durée, étapes, indices | automatique après 8 s |
| Quiz réussi | 2 | « Quiz réussi · Réussi ! » avec un anneau de score animé (90 %, seuil 70 %) — « Dès le premier essai. » | automatique après 8 s |
| Module terminé | 2 | « Module terminé, bravo Sara ! — 4 leçons · 2 labs · Quiz 85 % » | automatique après 8 s |
| Capstone terminé | 3 · grand (≈ 7 s, 30 fusées) | « Projet capstone terminé, bravo Sara ! » | bouton *Continuer* |
| Examen blanc réussi | 3 | « Examen blanc réussi : 78 % ! » | bouton *Continuer* |
| Phase du parcours terminée | 3 | « Phase 2 terminée ! — Build with dbt — 6 modules maîtrisés. En route pour la suite ! » | bouton *Continuer* |
| Parcours terminé | 3 | « Félicitations Sara, parcours terminé ! » | bouton *Continuer* |

**GIF au centre** : la carte affiche un sticker animé transparent tiré au hasard parmi 4 GIF GIPHY (jamais deux fois
le même de suite ; « Hide the pain Harold » est réservé au lab réussi après beaucoup de tentatives). L'emoji reste affiché
tant que le GIF charge, et le remplace si GIPHY est injoignable. La liste est dans `GIFS` (`Celebration.tsx`) : il suffit
d'y ajouter ou d'enlever un identifiant GIPHY (la fin de l'URL `giphy.com/gifs/...-<identifiant>`).
Le GIF est chargé directement depuis `media.giphy.com` par le navigateur de l'apprenant (sans transmettre la page d'origine).

Si une action débloque plusieurs étapes à la fois (la dernière leçon d'un module qui termine aussi la phase), la plus
importante est affichée en grand et les autres sont listées dessous (« ✓ Module terminé : Sources & Staging »).

Le message reste lisible et ne bloque jamais le travail : *Échap*, un clic en dehors ou *Continuer* le ferment, et le focus
revient où il était. Si l'utilisateur a demandé à réduire les animations dans son système, seule la carte s'affiche.

Code : `apps/api/src/services/celebrations.ts` (détection), `apps/web/src/components/Celebration.tsx` (animation et textes).
Tests : `apps/api/test/celebrations.test.ts`.

**Son** : à la fin d'une **phase** ou du **parcours**, la voix « Congratulations » (`apps/web/public/celebrations/congratulations.mp3`, 10 s)
est jouée avec le feu d'artifice. Un lien *Couper le son* sous le bouton la désactive pour les fois suivantes (choix mémorisé
dans le navigateur) ; fermer la carte arrête le son. Pour l'ajouter à d'autres étapes, compléter `SOUND_KINDS` dans `Celebration.tsx`.
