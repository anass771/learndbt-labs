# 15 — Test de l'isolation des apprenants (sur la VM GCP)

But : vérifier, **avec de vrais conteneurs**, que chaque apprenant a son workspace et qu'aucun ne peut voir ou atteindre un autre.
Durée : 30 à 40 minutes. À faire sur une VM de test (ou la VM de prod avant l'ouverture).

> Ce qui change depuis la correction : les conteneurs apprenants n'ont **aucun réseau** (`--network none`).
> VS Code (sans mot de passe) n'écoute que sur un **socket Unix**, dans un dossier monté dans ce seul conteneur.
> Le proxy de la plateforme est la seule porte, avec un jeton signé pour ce workspace précis.
> Le code est testé (`npm test`, dont `services/workspace/test/isolation.test.ts`), mais **le démarrage réel de code-server avec `--socket` n'a jamais été lancé** : c'est ce test qui le valide.

## 1. Mettre à jour la VM

```bash
cd /opt/learndbtlabs   # ou le dossier où la plateforme est installée (APP_DIR)
sudo git status -sb | head -1   # doit afficher ## main...origin/main (la branche de production)
```

```bash
sudo bash infra/deploy/update.sh   # récupère main (git pull), reconstruit les images et relance la plateforme
```

`update.sh` reconstruit l'image des workspaces (5 à 15 min), crée `/srv/learndbt/sockets`, supprime les anciens conteneurs apprenants (leurs fichiers restent) et relance la plateforme.

Vérifie que tout est démarré :

```bash
docker compose ps
```

```bash
docker compose exec -T api node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>r.json()).then(j=>console.log(j))"
```

Attendu : `ok: true` et `workspace` répond. Si le réseau `ldl-sandbox` existe encore, tu peux le supprimer : `docker network rm ldl-sandbox` (il n'est plus utilisé).

## 2. Préparer deux comptes de test

1. Sur `https://TON-DOMAINE/register`, crée **deux comptes** (par exemple `testa@…` et `testb@…`), avec deux noms différents (ex. « Alice Test » et « Bob Test »).
2. Connecte-toi en administrateur (voir `make-admin.sh`) → **Demandes d'accès** → approuve les deux (plan au choix).
3. Sans e-mails configurés, utilise le mot de passe choisi à l'inscription pour te connecter.

Utilise **deux navigateurs différents** (ou une fenêtre privée) : un compte par navigateur.

## 3. Ouvrir VS Code et le terminal avec chaque compte

Pour **chaque compte** :

1. Menu **Workspace** (ou démarre un **lab**) → **VS Code**.
2. VS Code doit s'ouvrir en moins de 30 secondes.
3. Crée un fichier `test-<nom>.txt` avec ton nom dedans (ex. `test-alice.txt`).
4. Ouvre un terminal (menu ☰ → Terminal → New Terminal) et lance :

```bash
whoami; id -u; echo "$PS1" | head -c 80; hostname
```

Attendu :
- le prompt affiche **`alice-test@lab`** (ou `bob-test@lab`), pas `learner` ;
- `id -u` donne `1000` (pas `0`) ;
- le terminal du site (éditeur léger) affiche le même prompt.

## 4. Lancer un lab avec chaque compte

Pour chaque compte, ouvre le **premier lab** (« Découvrir ton workspace… ») et fais la première étape. Attendu :
- le terminal, l'éditeur et `dbt` / `duckdb` marchent ;
- le bouton **Vérifier** valide l'étape ;
- le lab Git (chapitre 3) fonctionne aussi : `git init`, `git commit`, et le dépôt distant local (`git init --bare ~/remotes/…`).

### Vérification : aucun verrou DuckDB laissé par VS Code

Avec VS Code **ouvert** dans le workspace (laisse-le quelques secondes charger), lance un lab dbt, puis dans le terminal :

```bash
dbt run && dbt run
```

Attendu : les deux exécutions réussissent. Une erreur « Could not set lock on file … Conflicting lock is held in … python3 » signifierait qu'un processus de l'image garde la base ouverte : dans ce cas, lance `ps -o pid,etime,args -p <PID affiché>` et envoie-moi la ligne.
(Corrigé : l'extension dbt Power User, qui gardait la base ouverte, n'est plus dans l'image. Les anciens conteneurs sont recréés avec la nouvelle image au prochain démarrage du workspace, leurs fichiers restent.)

## 5. Lancer le script de vérification automatique

Avec les deux workspaces ouverts (VS Code chargé dans les deux navigateurs) :

```bash
sudo bash infra/deploy/test-isolation.sh
```

Le script contrôle, pour chaque conteneur : aucun réseau, aucun port, pas de privilège, utilisateur non-root, système de fichiers en lecture seule, **2 montages seulement**, pas de socket Docker, une seule interface (`lo`), **Internet inaccessible**, VS Code qui répond sur son socket. Puis, entre apprenants : un fichier créé chez A **n'existe pas** chez B.

Attendu : **tous les tests ✅** et `0 échecs`. Garde la sortie complète.

## 6. Tentative manuelle de « voler » le VS Code de l'autre

Depuis le **terminal du compte A** :

```bash
ip addr
```

```bash
curl -m 3 http://127.0.0.1:13337/ ; echo "code=$?"
```

```bash
ls /run/ide ; ls / | head -30
```

Attendu :
- `ip addr` : seulement l'interface `lo` ;
- `curl` : échec (connexion refusée / pas de réseau), **jamais** une page VS Code ;
- `/run/ide` : seulement `ide.sock` (le socket **de A**) ;
- aucun dossier des autres apprenants, aucun `/srv`, aucun `docker.sock`.

Depuis le terminal de A, vérifie aussi qu'on ne voit pas le fichier de B :

```bash
find / -xdev -name "test-bob.txt" 2>/dev/null; echo "trouvé=$?"
```

Attendu : rien trouvé (le fichier n'existe que chez B).

## 7. Accès direct à l'adresse du proxy sans jeton

Depuis ton ordinateur (hors connexion à la plateforme), dans un navigateur privé, ouvre l'adresse d'un VS Code déjà ouvert (`https://TON-DOMAINE/ide/ws_xxxx/`, visible dans la barre d'adresse de A) :

Attendu : page « **Session expirée** » (401), **pas** VS Code. Essaie aussi avec le compte B connecté : l'adresse du workspace de A doit rester refusée.

## 8. Arrêt automatique et redémarrage

```bash
docker ps --filter label=learndbt.workspace --format '{{.Names}}'
```

Arrête un conteneur à la main, puis recharge VS Code dans le navigateur de ce compte :

```bash
docker stop ldl-ws_XXXX   # remplace par un nom de la commande précédente
```

Attendu : page « Votre environnement démarre… » puis VS Code revient tout seul en quelques secondes, **avec le fichier créé à l'étape 3** (les fichiers persistent). Le socket est recréé (`ls /srv/learndbt/sockets/ws_XXXX/`).

## 9. Changement de nom

Compte A : **Réglages** → change le nom affiché → **Workspace** → bouton **Réinitialiser** (ou redémarre le workspace).
Attendu : le prompt prend le nouveau nom (les conteneurs gardent l'ancien nom jusqu'à leur recréation).

## 10. Résultat à me renvoyer

Si tout est ✅ : le point d'isolation est validé.

Si quelque chose échoue, envoie-moi :

```bash
docker ps -a --filter label=learndbt.workspace
```

```bash
docker logs --tail 80 ldl-ws_XXXX
```

```bash
docker compose logs --tail 80 workspace
```

```bash
ls -la /srv/learndbt/sockets /srv/learndbt/sockets/*
```

Points d'échec probables et réglages :
- **VS Code ne démarre pas** et `docker logs` mentionne `--socket` : l'option du code-server installé diffère. Envoie-moi la version (`docker run --rm learndbt-workspace code-server --version`), je corrige `infra/workspace-image/start.sh`.
- **Erreur de permission sur le socket** (`EACCES`) : vérifie le propriétaire de `/srv/learndbt/sockets/ws_…` (doit être `1000:1000`) ; le service des workspaces fait ce `chown` lui-même (il tourne en administrateur dans son conteneur).
- **« VS Code is not available for this workspace »** : le socket n'a pas été créé à temps ; regarde `docker logs` du conteneur apprenant.
