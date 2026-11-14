# 7. Design system

**Direction** : *iOS clean & professionnel + identité dbt (orange)* — sur la structure brief-inspired d'origine (trajectoire, phases, métriques).
Code : `apps/web/src/styles/tokens.css` (tokens), `app.css` (composants), `workspace.css` (environnement de dev),
`components/ui.tsx` (composants React).

## 7.1 Ce qui est repris de la logique du brief (et comment)

| Logique de la présentation | Traduction produit |
|---|---|
| « Le point de départ » | Onboarding : panneau *Your starting point* (niveau, compétences acquises, plan, objectif final, durée estimée) |
| La trajectoire | Rail de phases (dashboard), liste verticale ✓ → ○ jusqu'à la cible *Certification Ready* (Certification Center), pages de plan |
| Vagues 1 / 2 | **PHASE 01 · FUNDAMENTALS** … **PHASE 04 · PRODUCTION & CERTIFICATION** : numéro en mono, titre fort en capitales, description, progression, compétences |
| Suivi des certifications collaborateurs | Dashboard individuel : header de synthèse, modules terminés, prochaines échéances, objectifs globaux |
| Chiffres mis en avant | Rôle typographique *Metric* (52–72 px, chiffres tabulaires) systématique pour %, x / y, durées |
| Pages de synthèse | Écrans de résultats (quiz, examens blancs) : grand score, verdict, forces / axes d'amélioration, actions |
| Codes de statut | 4 statuts homogènes partout : ✓ Completed (vert) · → In progress (indigo, halo) · ○ Upcoming (contour) · 🔒 Locked (gris) |

L'inspiration reste **subtile** : pas d'effet « slide », pas de branding tiers ; un produit SaaS à part entière.

## 7.2 Couleurs

> **Refonte « iOS clean + identité dbt »** : fonds gris groupés façon iOS, cartes blanches sans bordure avec
> ombre douce, rayons généreux, boutons pilule, barres translucides (flou) et police système. L'orange dbt est
> **la seule couleur de marque**. Le workspace (éditeur + terminal) garde sa propre palette sombre (`--ws-*`).

| Rôle | Token | Clair | Sombre | Usage |
|---|---|---|---|---|
| Orange dbt (vif) | `--brand-vivid` | `#FF694A` | `#FF7A5C` | Aplats décoratifs : logo, barres de progression, carte « hero », statut en cours. Jamais pour du petit texte sur blanc |
| Orange profond | `--brand-primary` | `#C23B15` | `#FF8566` | Boutons principaux (texte blanc en clair), liens, élément actif du menu (≥ 4,5:1) |
| Orange doux | `--brand-primary-soft` | `#FFEFEA` | `rgba(255,105,74,.16)` | Fonds teintés : bouton secondaire, menu actif, badges |
| Hero | `--hero-bg` / `--hero-text` | dégradé `#FF7A5C → #F5593A` / `#1C1C1E` | idem | Cartes de synthèse (`card ink`) : texte sombre sur orange (≥ 4,5:1) |
| Succès | `--success` | `#1F7A35` | `#30D158` | Terminé, validé, correct |
| Avertissement | `--warning` | `#8F5A00` | `#FFD60A` | Indices, conflit de sauvegarde |
| Erreur | `--error` | `#C4283C` | `#FF6961` | Échec de check, réponse incorrecte |
| Neutres | `--bg` `--surface` `--text` `--text-muted` | `#F2F2F7` `#FFF` `#1C1C1E` `#636366` | `#000` `#1C1C1E` `#F5F5F7` `#A1A1A8` | Gris groupés iOS, cartes, texte |
| Séparateurs | `--border` | `rgba(60,60,67,.13)` | `rgba(84,84,88,.55)` | Lignes fines (hairline) ; les cartes n'ont pas de bordure en clair |
| Éditeur | `--ws-*` + thème Monaco `ldl-dark` | — | `#0B0E1F` fond | Workspace toujours sombre, inchangé |

Règles : une seule couleur de marque ; l'orange vif sert aux aplats, l'orange profond au texte et aux boutons ;
le statut ne repose jamais sur la couleur seule (icône + libellé). Composants : boutons pilule (primaire orange
profond, secondaire teinté, neutre gris), onglets en *segmented control*, cartes rayon 18 px, toasts pilule.

## 7.3 Typographie

| Rôle | Style | Exemples |
|---|---|---|
| **Eyebrow / Label** | 12 px, 650, capitales, interlettrage 0,12 em, muted ou primary | `LEARNING PATH`, `YOUR PROGRESS`, `CERTIFICATION CENTER`, `CURRENT SESSION` |
| **Large title** | 34 px, 680, interlettrage −0,022 em, ink | *Your learning journey.* · *Build real dbt skills.* |
| **Metric** | 52–72 px, 640, −0,04 em, chiffres tabulaires, unité réduite | `65%` · `12 / 20` · `78%` · `24 Labs` |
| Body | Police système 15–16 px, interligne 1,6–1,72, largeur de lecture 760 px | leçons |
| Interface | Police système : San Francisco (Apple), Segoe UI (Windows), Roboto (Android) |
| Code | JetBrains Mono 13 px | blocs de code, terminal, éditeur, numéros de phase |

## 7.4 Espacements, formes, profondeur

- Grille de 4 px (`--space-1` … `--space-16`) ; cartes 24 px de padding, sections 32 px.
- Rayons **généreux** façon iOS : 8 / 12 / 18 px, boutons et badges en pilule.
- Ombres douces plutôt que bordures en clair ; en sombre, surfaces élevées grises + bordure fine.
- Animations limitées aux transitions de progression (0,6–0,8 s) et au survol.

## 7.5 Composants

| Famille | Composants |
|---|---|
| Base | `Button` (primary, accent, secondary, ghost, danger ; sm/lg), `Badge` (statuts), `Chip` (sélection), champs, alertes, onglets, tables |
| Cartes | `card`, `card.ink` (synthèse bleu nuit), `card.accent-edge` (prochaine étape), `card.primary-edge` |
| Progression | `Progress` (thin / default / lg, success / accent), `Segments` (x / y modules), `Ring` (score), `StatusIcon` / `StatusBadge`, `SkillBars`, `phase-rail`, `trajectory`, `module-row` |
| Dashboard | Header de synthèse, Next step, Learning progress, Trajectory, Performance, Current session, Quick actions, Skills overview, Readiness |
| Quiz | `Question` (5 types, mode revue avec explication), grille de navigation d'examen, chronomètre, `AreasBlock` (forces / axes) |
| Labs | Étapes avec statut, liste de checks ✓ ✗ ○ + message, boîtes d'indices par niveau, barre de progression du lab |
| Code editor layout | Explorateur, onglets avec indicateur non sauvegardé, Monaco, bandeau de conflit, panneau historique + diff, terminal redimensionnable, barre d'état (`● Session Active · ✓ All changes saved · Environment: dbt Lab Workspace`) |
| Contenu | `Markdown` (coloration SQL/Jinja/YAML/bash/Python, callouts *Note*, *Best practice*, *Common mistake*, *Certification focus*) |

### Logo « Grille L »

Une table 3×3 dont les cellules remplies dessinent le L de *Learn* ; la dernière cellule (sombre, ou orange sur fond
sombre) représente le résultat. Deux formes, selon la taille :

| Forme | Où | Fichiers |
|---|---|---|
| **Grille complète** (9 cellules) | ≥ 64 px : icône iPhone, icône d'app, en-tête des e-mails | `public/brand/*` |
| **Forme réduite** (L plein + cellule résultat) | < 64 px : favicon, menu, en-têtes lab / workspace / examen, connexion | `BrandMark` (`ui.tsx`), `public/favicon.svg`, `favicon.ico` |

La grille devient illisible en dessous d'environ 30 px ; la forme réduite garde la même silhouette.

## 7.6 Accessibilité (WCAG 2.1 AA visé)

- Contrastes de texte ≥ 4,5:1 et bordures de contrôles ≥ 3:1, clair et sombre ; texte sur aplat de marque via `--on-brand`. **0 violation axe-core sur 29 écrans** — rapport complet : [09-audit-accessibilite.md](09-audit-accessibilite.md).
- Focus visible (anneau `--focus-ring`) sur tous les éléments interactifs ; navigation clavier (explorateur : F2 renommer, Suppr supprimer ; Ctrl+S).
- Rôles ARIA : `progressbar` avec valeurs, `tablist`, `radiogroup`, `timer`, régions `aria-live` pour la sauvegarde et les toasts, libellés sur toutes les icônes-boutons.
- Les statuts combinent icône + texte ; les réponses de quiz utilisent de vrais `radio`/`checkbox` dans des `fieldset`.
- Thème sombre complet, piloté par `prefers-color-scheme` ou forcé, sans flash au chargement.
