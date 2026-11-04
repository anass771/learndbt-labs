# 9. Audit d'accessibilité (WCAG 2.1 AA)

Réalisé avec le skill *design:accessibility-review* : calcul des contrastes des tokens, scan automatisé **axe-core 4.10**
(règles `wcag2a` + `wcag2aa`) sur **29 écrans réels** (thèmes clair et sombre, utilisateur et admin, lab avec
Monaco + terminal), et vérification de l'ordre de tabulation.

## Résumé

| | Avant corrections | Après corrections |
|---|---|---|
| Écrans avec violations axe | 24 / 29 | **0 / 29** |
| Critiques | 1 (rôle `tablist` invalide dans l'éditeur) | 0 |
| Sérieuses | contraste (×120 nœuds env.), `aria-label` sur `span` sans rôle, lien indistinct dans une alerte, blocs de code défilants non focusables | 0 |

## Corrections appliquées

| # | Problème | Critère | Correction |
|---|---|---|---|
| 1 | Texte d'accent, succès, avertissement, erreur < 4,5:1 en clair (2,6 à 4,4) | 1.4.3 | Tokens assombris : accent `#C2410C`, success `#0F7A47`, warning `#8F5A00`, error `#BF2A40` ; le corail vif n'est plus que décoratif (`--brand-accent-vivid`) |
| 2 | Texte blanc sur bouton corail (2,85:1) et sur primaire en sombre (3,26:1) | 1.4.3 | Token `--on-brand` : blanc en clair, encre `#0A0D1C` en sombre (5,9:1) ; primaire sombre `#8391FF` |
| 3 | `--text-subtle` 2,9:1 (clair) / 4,3:1 (sombre) | 1.4.3 | `#666E8C` (4,7:1) / `#858DB3` (5,5:1) |
| 4 | Bordures de champs 1,5:1 | 1.4.11 | `--border-input` ≥ 3:1 |
| 5 | Opacité réduite sur modules verrouillés / achievements | 1.4.3 | Fond teinté + couleur muted au lieu de l'opacité |
| 6 | Coloration syntaxique (chaînes, Jinja, nombres) < 4,5:1 | 1.4.3 | Teintes assombries en thème clair |
| 7 | Panneau d'authentification illisible en sombre (blanc sur `--brand-ink` inversé) | 1.4.3 | Fond fixe bleu nuit |
| 8 | `aria-label` sur des icônes de statut sans rôle | 4.1.2 | `role="img"` + libellé (Completed / In progress / Upcoming / Locked) |
| 9 | Onglets de l'éditeur non atteignables au clavier ; bouton de fermeture en `span` | 2.1.1 / 4.1.2 | `tabIndex`, Entrée/Espace pour activer, Suppr pour fermer, vrai `button` ; `tablist` ne contient que des `tab` |
| 10 | Blocs de code défilants non focusables | 2.1.1 | `tabindex="0"` sur `pre` |
| 11 | Pas de lien d'évitement ni de landmark principal | 2.4.1 | « Skip to content » + `<main id="main">` |
| 12 | Liens dans les alertes distingués par la seule couleur | 1.4.1 | Soulignement + graisse |
| 13 | Limite de temps en mode entraînement | 2.2.1 | Mode entraînement non chronométré (fenêtre 24 h) ; seul le mode examen simule le chrono officiel |

## Points vérifiés conformes

- Ordre de tabulation : *Skip to content* → logo → navigation → contenu.
- Formulaires : `label` associé à chaque champ, erreurs annoncées (`role="alert"`).
- Quiz : vrais `radio`/`checkbox` groupés en `fieldset` ; statut correct/incorrect par texte + icône, pas seulement la couleur.
- Régions dynamiques : sauvegarde (`aria-live`), toasts (`role="status"`), chronomètre (`role="timer"`), barres de progression (`role="progressbar"` + valeurs).

## Reste à faire (hors périmètre automatisé)

- Test manuel lecteur d'écran (NVDA, VoiceOver), notamment Monaco et xterm (accessibilité propre à ces composants : activer `screenReaderMode` de xterm sur préférence utilisateur).
- Zoom 200 % / reflow 320 px sur le workspace (layout conçu pour desktop ; empilement vertical prévu < 1000 px).
- Cibles tactiles 44 px (critère 2.5.5, niveau AAA) pour les icônes-boutons de 34 px.
