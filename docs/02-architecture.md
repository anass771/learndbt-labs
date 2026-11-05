# 2. Architecture technique

## 2.1 Vue d'ensemble

```text
                         ┌──────────────────────────────────────────────┐
  Navigateur             │  Frontend — apps/web (React 18 + Vite + TS)   │
  ────────────           │  Dashboard · Cours · Quiz · Certification     │
                         │  Workspace : Monaco + xterm.js                │
                         └──────────┬───────────────────────┬───────────┘
                     cookie de session (HTTP)        jeton signé (HTTP + WebSocket)
                                    │                       │
              ┌─────────────────────▼──────┐     ┌──────────▼─────────────────────────┐
              │ Backend — apps/api         │     │ Workspace Service — services/workspace│
              │ Fastify 5 · node:sqlite    │────►│ Fastify 5 · node-pty · WebSocket      │
              │ Auth · Plans · Sessions    │ x-internal-secret                          │
              │ Progression · Quiz · Mock  │     │ Fichiers · Autosave · Historique      │
              │ Certification · Admin      │     │ Terminal · Setup labs · Validation    │
              │ ❌ n'exécute aucun code     │     │ ✅ seul composant qui exécute du code  │
              └──────────┬─────────────────┘     └──────────┬────────────────────────────┘
                         │                                  │ driver docker (prod) / local (dev)
                 ┌───────▼────────┐          ┌──────────────▼───────────────────────────────┐
                 │ SQLite (WAL)   │          │ 1 conteneur durci par utilisateur              │
                 │ → PostgreSQL   │          │ bash · git · Python · dbt-core 1.x · DuckDB     │
                 └────────────────┘          │ volume persistant /workspace (ses fichiers)    │
                                             └────────────────────────────────────────────────┘
```

| Composant | Responsabilités | Technologies |
|---|---|---|
| **Frontend** `apps/web` | UI, dashboard, cours, quiz, intégration éditeur/terminal, résultats | React 18, React Router 6, Vite 6, Monaco Editor (bundle local), xterm.js, marked, design system CSS maison |
| **Backend** `apps/api` | Authentification, utilisateurs, sessions de formation, progression, quiz, labs (orchestration), certification, admin, persistance | Fastify 5, `node:sqlite` (zéro dépendance native), scrypt, cookies httpOnly |
| **Workspace Service** `services/workspace` | Création des workspaces, isolation, exécution des commandes, terminal, persistance des fichiers, historique, validation des labs | Fastify 5, @fastify/websocket, node-pty, drivers Docker / local |
| **Image sandbox** `infra/workspace-image` | Environnement du learner | python:3.12-slim, git, dbt-core 1.x, dbt-duckdb, pandas, utilitaire `sql` |
| **Contenu** `content/` | Curriculum source (modules, leçons, quiz, labs, plans, objectifs) | YAML validé à l'import |

## 2.2 Séparation des responsabilités et sécurité

**Règle d'or : le backend principal n'exécute jamais de code utilisateur.** Toute commande (terminal, `dbt`,
`git`, requêtes de validation) passe par le Workspace Service, qui l'exécute dans le conteneur de l'utilisateur.

### Authentification et autorisations

- Mots de passe : `scrypt` (N=16384, sel aléatoire), comparaison en temps constant.
- Sessions : jeton aléatoire 256 bits en cookie `httpOnly`, `SameSite=Lax`, stocké **haché** (SHA-256) en base, expiration 14 j.
- CSRF : toute mutation `/api/*` exige `Content-Type: application/json` (impossible depuis un formulaire cross-site sans pré-vol CORS, jamais autorisé).
- Rôles `learner` / `admin` ; toutes les ressources utilisateur sont filtrées par `user_id` (testé : un utilisateur n'accède pas aux tentatives d'un autre).
- Accès au workspace : le backend émet un **jeton HMAC-SHA256 de courte durée** (1 h) contenant `{uid, ws, exp}` ; le Workspace Service le vérifie (temps constant) pour chaque requête HTTP et chaque WebSocket. Les appels serveur-à-serveur utilisent un secret partagé (`x-internal-secret`).

### Isolation des workspaces (driver Docker)

| Mesure | Paramètre |
|---|---|
| Un conteneur par workspace | `ldl-<workspace_id>` |
| Utilisateur non-root | `--user 1000:1000` |
| Capacités supprimées | `--cap-drop ALL`, `--security-opt no-new-privileges` |
| Système de fichiers en lecture seule | `--read-only` + `--tmpfs /tmp` |
| Réseau coupé par défaut | `--network none` (configurable pour `dbt deps`) |
| Quotas | `--memory 1g --cpus 1 --pids-limit 256` |
| Montage unique | seul le dossier du workspace est monté en `/workspace` |
| Arrêt sur inactivité | après 30 min ; les fichiers restent sur le volume |

Côté API fichiers : identifiants validés par regex, chemins confinés (`resolveInside` refuse `..`, chemins absolus
et **liens symboliques sortant du workspace**), taille max 1 Mo, fichiers binaires refusés, écriture atomique.

> **Production** : le Workspace Service pilote Docker via le socket ; en production, isoler ce service sur des
> nœuds dédiés et utiliser un runtime renforcé (gVisor/Kata, ou Kubernetes avec un Pod par workspace,
> `PodSecurity restricted`, NetworkPolicy). L'interface `Driver` permet d'ajouter un driver Kubernetes sans
> toucher au reste.

Le **driver local** (processus sur l'hôte) existe uniquement pour le développement et les tests ; il affiche un
avertissement et n'offre aucune isolation des commandes.

### VS Code par utilisateur (code-server)

Chaque conteneur exécute **code-server** (VS Code complet) sur un réseau Docker interne sans Internet ; le
Workspace Service l'expose via un proxy authentifié `/ide/<workspace>/` (port 4101) et gère le cycle de vie
(création, arrêt sur inactivité, réveil, recréation sur nouvelle image). Détails, décisions D1–D14 et mesures du
POC : [10-poc-vps-gratuit.md](10-poc-vps-gratuit.md).

## 2.3 Workspace : persistance, autosave et versioning

```text
.data/workspaces/<ws_id>/
├── home/                     ← monté en /workspace dans le conteneur
│   ├── .home/                (HOME : .bash_history…)
│   └── labs/<lab_id>/        un dossier autonome par lab (projet dbt, base DuckDB, .git du learner)
└── meta/                     ← privé au service, jamais monté
    ├── history.sqlite        index des versions (chemin, hash, source, date)
    ├── blobs/ab/abcdef…      contenus adressés par SHA-256 (dédupliqués)
    └── archive/<lab>-<ts>/   dossiers archivés lors d'un « Reset lab »
```

- **Autosave** : l'éditeur sauvegarde 700 ms après la dernière frappe (`PUT /file`) ; `Ctrl+S` force la sauvegarde.
- **Concurrence** : chaque écriture envoie le hash de base ; si le fichier a changé sur disque (terminal, `sed`, `dbt`), le service répond `409` et l'UI propose *Charger la version disque* / *Garder ma version* (`⚠ Sync issue`).
- **Coupure réseau** : le contenu est conservé en brouillon `localStorage` et renvoyé automatiquement (retry 5 s) ; au rechargement, le brouillon est restauré.
- **Historique** : chaque sauvegarde crée une version (les rafales de sauvegardes de l'éditeur sont fusionnées sur 20 s) ; les fichiers modifiés depuis le terminal sont capturés après chaque activité du terminal et avant chaque validation. L'UI permet de **voir, comparer (diff côte à côte) et restaurer** une version.
- **Git pédagogique préservé** : l'historique est indépendant du `.git` de l'apprenant, qui reste libre d'utiliser `git status/add/commit/branch/merge`.
- **Persistance** : fermeture du navigateur, déconnexion, arrêt du conteneur pour inactivité, reprise plusieurs jours plus tard — les fichiers vivent sur le volume ; le conteneur est recréé/redémarré à la demande.

## 2.4 Moteur de validation des labs

Un lab = contexte + objectif + `setup` (template, fichiers, commandes d'init) + étapes. Chaque étape déclare des
**checks** évalués contre l'environnement réel de l'utilisateur :

| Type | Vérifie |
|---|---|
| `file_exists` / `file_absent` | présence d'un fichier ou dossier |
| `file_matches` / `file_absent_pattern` | regex présente / absente dans un fichier |
| `yaml` | YAML valide + requête de chemin (`sources.*.tables.*.name`) : `contains`, `contains_all`, `equals`, `exists` |
| `command` | code retour, sortie (`output_matches`, `output_equals_lines`) d'une commande exécutée dans le sandbox |
| `dbt_node` | via `dbt parse` → `manifest.json` : dépendances, matérialisation, config (match partiel), access, group, description |
| `manifest_tests` / `manifest_unit_test` / `manifest_count` / `manifest_exposure` | tests génériques attachés, unit tests, exposures |
| `run_results` | dernière exécution réelle : nœuds inclus/exclus, statuts, message (snapshot pris avant toute commande de validation, puis restauré pour ne pas fausser `dbt retry`) |
| `sql` | requête (ou fichier SQL) sur DuckDB en lecture seule : nb de lignes, colonnes, unicité, valeur |
| `sql_file_equivalent` | équivalence stricte (EXCEPT ALL dans les deux sens) entre une requête legacy et une relation refactorisée |
| `git` | `min_commits`, `branch_exists`, `tag_exists`, `merged`, `clean` |

Les étapes sont validées **dans l'ordre** (les milestones du capstone aussi), tout en permettant de revalider
une étape précédente. Les indices sont révélés niveau par niveau et tracés (`hints_revealed`).

**Garantie de qualité** : `npm run test:e2e -w services/workspace` provisionne chaque lab, vérifie que la première
étape échoue avant tout travail, applique une solution de référence et vérifie que **toutes les étapes passent**
avec un vrai dbt + DuckDB (20/20 labs validés).

## 2.5 Choix techniques et évolutivité

| Choix | Raison | Évolution prévue |
|---|---|---|
| `node:sqlite` (SQLite WAL) | Zéro dépendance native, démarrage instantané, transactions | SQL standard, schéma portable → PostgreSQL (remplacer `Db`) |
| DuckDB pour les labs | Base embarquée, isolée par lab, adaptée à dbt | Profils additionnels : PostgreSQL (conteneur), Snowflake/BigQuery/Databricks (credentials par environnement) via le template de lab |
| dbt-core 1.x | Version couverte par le guide de certification actuel | Paramètre de build de l'image (`dbt-core>=1.10,<2`) |
| Contenu YAML → base | Revue de code du curriculum + édition admin | Import incrémental, workflow brouillon/publication (`status`) |
| Objectifs de certification identifiés | Mise à jour du guide sans casser les liens | Versionner `guide_version`, migrer les mappings |
| Interface `Driver` | Docker aujourd'hui | Kubernetes (Pod par workspace), Firecracker |
| Plateforme multi-technologies | Modèle générique (plans, modules, labs, skills) | Autres parcours (Airflow, Spark…) = nouveau dossier de contenu + nouvelle image sandbox |

## 2.6 API (résumé)

| Préfixe | Endpoints principaux |
|---|---|
| `/api/auth` | `register`, `login`, `logout`, `me` ; `PATCH /api/me` |
| `/api/catalog` | plans, modules, phases, domaines (public) |
| `/api/me/*` | `session` (onboarding), `dashboard`, `plan`, `profile`, `notes`, `heartbeat`, `errors`, `quiz-history` |
| `/api/modules/:id`, `/api/lessons/:id[/complete]` | contenu et progression |
| `/api/quizzes/:id[/attempts]`, `/api/quiz-attempts/:id` | quiz et résultats |
| `/api/labs[/:id][/start|/validate|/reset|/hints/:step]`, `/api/workspace/token` | labs |
| `/api/certification`, `/api/mock-exams`, `/api/mock-attempts/:id[/responses|/check|/submit]` | certification |
| `/api/admin/*` | `meta`, `stats`, `users`, CRUD générique `/:entity[/:id]`, `versions`, `restore` |

Workspace Service : `GET /files`, `GET|PUT /file`, `POST /fs`, `GET /history[/:id]`, `POST /history/:id/restore`,
`GET /status`, `WS /terminal` ; interne : `/internal/workspaces/:ws/{ensure, labs/:lab/setup|reset|validate}`.
