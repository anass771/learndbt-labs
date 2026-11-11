# 12. Discussions sous les leçons et les étapes de lab

Chaque **leçon** et chaque **étape de lab** (ou milestone du capstone) a sa propre section *Discussion* :
un espace de questions-réponses **visible par tous les comptes validés** (apprenants, formateurs, admins).

## 12.1 Ce que l'apprenant peut faire

| Action | Qui |
|---|---|
| Poser une question, répondre (un niveau de réponses) | tout compte actif |
| Modifier ou supprimer son message | l'auteur |
| Marquer la question comme résolue / rouverte | l'auteur de la question, formateurs, admins |
| Signaler un message (motif facultatif) | tout compte actif, sauf l'auteur |

Les messages acceptent le **Markdown**, avec une barre d'outils :

- **Code block** : bloc de code coloré, avec choix du langage (SQL, Jinja/SQL, YAML, Terminal, Python, Texte/logs) ;
- **`x`** : code en ligne ;
- **Spoiler** : bloc `:::spoiler … :::` replié tant que le lecteur ne clique pas dessus (à utiliser pour les solutions) ;
- **Image** : bouton *Image*, **copier-coller** d'une capture (`Ctrl` + `V`) ou glisser-déposer dans la zone de saisie.
  PNG, JPEG, GIF ou WebP, 5 Mo maximum (format vérifié sur le contenu du fichier, jamais de SVG). Les grandes images
  sont réduites dans le navigateur (1 920 px) ; les GIF restent animés. Elles sont stockées dans la base
  (`discussion_images`) et servies uniquement aux comptes connectés.
- **Preview** pour relire avant d'envoyer, `Ctrl` + `Entrée` pour publier.
- Le bouton s'appelle **Ajouter un commentaire** ; l'interface de la discussion suit la langue de l'apprenant (FR/EN).

Sécurité : le HTML est toujours échappé, seuls les liens `http(s)` et `mailto` sont actifs (ouverts dans un nouvel onglet,
`rel="nofollow noopener"`), les images sont affichées comme des liens. 8 000 caractères maximum par message,
30 messages par heure et par compte.

Dans un lab, la discussion s'ouvre depuis l'étape (*Discussion · n questions*), sans quitter l'éditeur.
Les étapes encore verrouillées n'affichent pas de discussion. Un lien `/app/labs/<lab>?step=<étape>` ouvre
directement l'étape concernée.

## 12.2 Modération (publication immédiate)

- Les **formateurs et admins** répondent avec un badge (*Trainer* / *LearnDBT team*), peuvent **épingler une réponse**
  (la question passe alors en « résolue »), **masquer** un message (motif facultatif, visible par l'auteur) ou le restaurer.
- Les **admins** peuvent aussi supprimer définitivement un message.
- Portail **Admin → Discussions** : messages signalés (avec les motifs), masqués, ou tous les messages, avec un lien vers
  la leçon ou l'étape pour répondre dans le contexte. Le nombre de messages signalés s'affiche dans la navigation et sur le dashboard.
- Masquages, restaurations, suppressions par un admin et rejets de signalements sont inscrits au **journal d'audit**.

## 12.3 Données et RGPD

Tables `discussion_posts` (cible `lesson:<id>` ou `lab:<lab>:<étape>`, `parent_id` pour les réponses) et
`discussion_reports`, créées automatiquement au démarrage. L'export *My data* inclut les messages et signalements
de l'apprenant. À la suppression d'un compte, ses messages sont effacés ; une question qui a reçu des réponses
reste sous la forme « question supprimée » pour que les réponses des autres restent lisibles.

Tests : `apps/api/test/discussions.test.ts` (accès réservé aux comptes validés, cibles inexistantes, code et spoilers,
réponses, édition, résolution, épinglage, signalement, masquage, file de modération, suppression, RGPD).
