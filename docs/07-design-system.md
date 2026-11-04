# 7. Design system

**Direction** : *brief-inspired professional design + Modern SaaS + Technical Learning Platform + Developer Experience.*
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

> La présentation de référence n'ayant pas été jointe, la palette part des consignes (sérieux corporate, bleu nuit,
> sobriété) et reste **centralisée en tokens** pour être recalée en un seul fichier.

| Rôle | Token | Clair | Sombre | Usage |
|---|---|---|---|---|
| Ink (bleu nuit) | `--brand-ink` | `#0F1535` | `#E9ECFF` | Titres, header du dashboard, sidebar brand |
| Primary | `--brand-primary` | `#3D4EF2` | `#8391FF` | Actions, « in progress », liens, focus |
| Secondary | `--brand-secondary` | `#0EA5B7` | `#38C7D6` | Séries de données secondaires |
| Accent | `--brand-accent` | `#C2410C` | `#FF8A63` | **Uniquement** « Next step », points à améliorer (corail vif `#FF6A3D` réservé au décor : point du logo) |
| Success | `--success` | `#0F7A47` | `#3CCF8E` | Terminé, validé, correct |
| Warning | `--warning` | `#8F5A00` | `#F2B544` | Indices, sauvegarde en conflit |
| Error | `--error` | `#BF2A40` | `#FF6B7F` | Échec de check, réponse incorrecte |
| Neutres | `--bg` `--surface` `--border` `--text` `--text-muted` | `#F5F6FA` `#FFF` `#E3E6EF` `#11163A` `#5A6382` | `#0A0D1C` `#121630` `#232A4B` `#E6E9F8` `#A1A8C9` | Fonds, cartes, texte |
| Éditeur | `--ws-*` + thème Monaco `ldl-dark` | — | `#0B0E1F` fond, `#A99CFF` mots-clés, `#7EE2B8` chaînes, `#FDBA74` nombres | Workspace toujours sombre |

Règles : une seule couleur d'accent par écran ; le statut ne repose jamais sur la couleur seule (icône + libellé).

## 7.3 Typographie

| Rôle | Style | Exemples |
|---|---|---|
| **Eyebrow / Label** | 12 px, 650, capitales, interlettrage 0,12 em, muted ou primary | `LEARNING PATH`, `YOUR PROGRESS`, `CERTIFICATION CENTER`, `CURRENT SESSION` |
| **Large title** | 34 px, 680, interlettrage −0,022 em, ink | *Your learning journey.* · *Build real dbt skills.* |
| **Metric** | 52–72 px, 640, −0,04 em, chiffres tabulaires, unité réduite | `65%` · `12 / 20` · `78%` · `24 Labs` |
| Body | Inter 15–16 px, interligne 1,6–1,72, largeur de lecture 760 px | leçons |
| Code | JetBrains Mono 13 px | blocs de code, terminal, éditeur, numéros de phase |

## 7.4 Espacements, formes, profondeur

- Grille de 4 px (`--space-1` … `--space-16`) ; cartes 24 px de padding, sections 32 px.
- Rayons **retenus** : 4 / 8 / 12 px (pas de cartes « pilule »).
- Bordures plutôt qu'ombres (ombre légère en clair, aucune en sombre).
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

## 7.6 Accessibilité (WCAG 2.1 AA visé)

- Contrastes de texte ≥ 4,5:1 et bordures de contrôles ≥ 3:1, clair et sombre ; texte sur aplat de marque via `--on-brand`. **0 violation axe-core sur 29 écrans** — rapport complet : [09-audit-accessibilite.md](09-audit-accessibilite.md).
- Focus visible (anneau `--focus-ring`) sur tous les éléments interactifs ; navigation clavier (explorateur : F2 renommer, Suppr supprimer ; Ctrl+S).
- Rôles ARIA : `progressbar` avec valeurs, `tablist`, `radiogroup`, `timer`, régions `aria-live` pour la sauvegarde et les toasts, libellés sur toutes les icônes-boutons.
- Les statuts combinent icône + texte ; les réponses de quiz utilisent de vrais `radio`/`checkbox` dans des `fieldset`.
- Thème sombre complet, piloté par `prefers-color-scheme` ou forcé, sans flash au chargement.
