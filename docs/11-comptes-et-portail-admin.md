# 11. Validation des comptes, emails et portail administrateur

## 11.1 Cycle de vie d'un compte

```text
Inscription ──► EN ATTENTE ──(admin accepte)──► ACTIF ──(admin suspend)──► SUSPENDU
                    │                              ▲                          │
                    └──(admin refuse)──► REFUSÉ ───┘ (peut être accepté plus tard)  └──(réactivation)──► ACTIF
```

| Statut | L'utilisateur peut… |
|---|---|
| En attente / refusé / suspendu | se connecter pour voir sa page de statut, choisir la langue de ses emails, exporter ou supprimer ses données |
| Actif | utiliser toute la plateforme |

Le blocage est appliqué **côté serveur** sur toutes les routes d'apprentissage. En particulier, aucun environnement
VS Code ne peut être démarré par un compte non validé : la VM est protégée des inscriptions abusives.

Les comptes existants avant cette version restent actifs. `make-admin.sh` active aussi le compte qu'il promeut.

## 11.2 Formulaire d'inscription

Il contient : nom, email, mot de passe, entreprise ou école, poste, motivation (facultative), langue des emails
(FR/EN) et consentement RGPD obligatoire, avec un lien vers la page `/privacy`.

## 11.3 Emails

| Événement | Destinataire | Modèle |
|---|---|---|
| Inscription | Demandeur | « Votre demande a bien été reçue » |
| Inscription | `ADMIN_NOTIFY_EMAIL` (contact@learndbtlabs.com) | « Nouvelle demande d'accès » + détails + lien vers le portail |
| Acceptation | Apprenant | « 🎉 Bienvenue — votre accès est activé » : parcours, promotion, message personnel facultatif, bouton de connexion |
| Refus | Demandeur | Message courtois, motif facultatif |
| Suspension / réactivation | Apprenant | Information, motif facultatif |

- **Envoi** : SMTP de l'hébergement Namecheap (`learndbtlabs.com:465`, TLS) depuis `noreply@learndbtlabs.com`, avec réponse vers `contact@learndbtlabs.com`.
- **Fiabilité** : les emails passent par une file d'attente (`email_outbox`), avec de nouvelles tentatives à 1, 5, 15 et 60 min puis toutes les 6 h. Une panne SMTP ne bloque jamais une validation.
- **Suivi** : chaque email est visible dans *Portail → Emails* (envoyé, en attente, échec + erreur), avec un bouton *Retry* et un envoi de test.
- **Langue** : celle choisie par l'apprenant. Le contenu saisi par les utilisateurs est échappé.

Configuration dans le fichier `.env` du serveur :

```text
SMTP_HOST=learndbtlabs.com
SMTP_PORT=465
SMTP_USER=noreply@learndbtlabs.com
SMTP_PASSWORD=<mot de passe de la boîte>
MAIL_REPLY_TO=contact@learndbtlabs.com
ADMIN_NOTIFY_EMAIL=contact@learndbtlabs.com
```

Pour éviter les spams : dans *cPanel → Email Deliverability*, SPF et DKIM doivent être au vert pour `learndbtlabs.com`.

## 11.4 Portail administrateur (`/admin`)

C'est un espace séparé de l'interface apprenant (navigation propre). Les administrateurs et formateurs y arrivent
directement après la connexion.

| Page | Admin | Formateur | Contenu |
|---|---|---|---|
| Dashboard | ✅ | ✅ | Demandes en attente, apprenants actifs, progression et préparation moyennes, apprenants en difficulté (inactifs depuis 7 j ou moyenne < 50 %), meilleurs apprenants, charge des environnements, alertes emails |
| Access requests | ✅ | — | Liste des demandes (entreprise, poste, motivation, langue), sélection multiple, **accepter** (plan, promotion, message personnel) / **refuser** (motif, email facultatif) |
| Learners | ✅ | ✅ (lecture) | Liste filtrable (statut, promotion, rôle, recherche) : progression, préparation, score moyen, labs, dernière activité, alerte « at risk » |
| Fiche apprenant | ✅ | ✅ (lecture) | Modules, labs, quiz et examens blancs, domaines d'examen, compétences, points faibles (carnet d'erreurs), temps passé sur 30 j, activité, historique ; actions : ouvrir son VS Code, changer plan / promotion / rôle, suspendre / réactiver, exporter, supprimer |
| Cohorts | ✅ | ✅ (lecture) | Promotions avec dates, membres, actifs de la semaine, progression et préparation moyennes |
| Discussions | ✅ | ✅ (sans suppression définitive) | Messages signalés, masqués ou récents des discussions sous les leçons et étapes de lab ; masquer / restaurer / garder ([détails](12-discussions.md)) |
| Environments | ✅ | ✅ | Supervision des VS Code (état, RAM, CPU, arrêt, redémarrage) |
| Audit log | ✅ | — | Demandes, validations, refus, suspensions, changements de rôle / plan / promotion, exports et suppressions, emails de test |
| Emails | ✅ | — | Configuration SMTP, email de test, historique et relance |
| Content | ✅ | — | Plans, modules, leçons, labs, quiz, questions, examens blancs, objectifs (existant, versionné) |

## 11.5 RGPD

- **Information et consentement** : page `/privacy`, avec consentement recueilli et horodaté à l'inscription.
- **Portabilité** : l'apprenant télécharge toutes ses données en JSON (*Settings → My data*). L'admin peut faire de même depuis la fiche apprenant.
- **Effacement** : l'apprenant (mot de passe requis) ou l'admin (confirmation par l'email) supprime le compte, tout l'historique et **l'environnement VS Code avec ses fichiers**. Le journal d'audit conserve l'action mais anonymise l'adresse.
- **Transparence** : chaque ouverture d'environnement par un formateur apparaît dans l'activité de l'apprenant.

## 11.6 Tests

`npm test -w apps/api` couvre l'inscription en attente, le blocage (y compris de VS Code), les notifications,
l'acceptation avec plan, promotion et message, l'envoi **SMTP réel vers un serveur de test**, le refus en masse, la
suspension et la réactivation, le journal, les droits formateur, les erreurs SMTP, l'export et la suppression RGPD,
et les modèles FR/EN (30 tests). Le parcours complet a aussi été vérifié dans le navigateur, et l'accessibilité
avec axe-core (0 violation).
