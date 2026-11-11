# 14. Badges et retour d'expérience

## 14.1 Badges

27 badges en 5 familles, chacun bronze, argent ou or. Chaque famille a sa silhouette (bouclier pour le parcours, médaille ronde pour le rythme, hexagone pour la pratique, rosette pour la maîtrise, losange pour la communauté), son émail de couleur, et chaque badge son emblème ; le niveau se lit au bord métallique, et les badges or ont des rubans. Le catalogue est défini dans le code
(`apps/api/src/services/achievements.ts`, textes FR/EN) et synchronisé en base au démarrage : les badges déjà
obtenus sont conservés d'une version à l'autre.

| Famille | Badges |
|---|---|
| Parcours | Premier pas (1ʳᵉ leçon) · une médaille par **phase terminée** (Fondations posées, Bâtisseur, Ingénieur, Prêt pour la prod) · Architecte du capstone · Diplômé·e (parcours terminé) |
| Rythme | En jambes (3 jours d'affilée) · Régulier (7 jours différents) · En feu (7 jours d'affilée) · Sprint (10 leçons/labs en 7 jours) · Marathon (5 h en 7 jours) · Guerrier du week-end · Le retour (reprise après 2 semaines de pause) |
| Pratique | Les mains dans le code (1ᵉʳ lab) · Habitué des labs (5) · Vétéran des labs (15) · Autonome (3 labs sans indice) · Du premier coup (3 labs validés sans échec) |
| Maîtrise | Sans-faute (100 % à un quiz) · Vif d'esprit (5 quiz réussis du premier coup) · Chasseur d'erreurs (10 erreurs corrigées) · Prêt pour l'examen (examen blanc réussi) · Prêt·e pour la certif (80 % de préparation) |
| Communauté | Esprit curieux (1ʳᵉ question) · Coup de main (réponse épinglée par un formateur) · Votre avis compte (retour d'expérience donné) |

- Les badges sont vérifiés à chaque leçon, lab, quiz ou examen terminé, et à chaque visite du tableau de bord
  (pour les badges de rythme). Un badge obtenu avec une étape s'affiche dans la carte de félicitations ;
  sinon une notification discrète apparaît.
- Page **Badges** (`/app/badges`) : badges obtenus avec la date, et progression vers les autres (ex. 4/7 jours).
  Les badges de phase d'une phase absente du parcours de l'apprenant ne sont pas affichés.
- Tableau de bord et profil : derniers badges obtenus. Portail : badges de chaque apprenant sur sa fiche.

## 14.2 Retour d'expérience

- S'ouvre quand **80 %** du parcours est terminé : carte en haut du tableau de bord (tant que l'avis n'est pas donné),
  section en bas de *My learning plan*, page `/app/feedback`, et bouton *Donner mon avis* dans la carte « parcours terminé ».
- Une note de 1 à 5 étoiles (obligatoire, accessible au clavier) et un commentaire facultatif (3 000 caractères).
  Un avis par parcours, modifiable.
- Portail **Admin → Feedback** (admins et formateurs) : note moyenne, répartition des notes, commentaires avec
  l'apprenant, son parcours et sa promotion. La note moyenne apparaît aussi sur le tableau de bord du portail
  et l'avis sur la fiche de l'apprenant.
- RGPD : inclus dans l'export *My data*, supprimé avec le compte.

Tests : `apps/api/test/badges.test.ts`.
