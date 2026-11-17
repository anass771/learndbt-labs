# 10. POC « VS Code par utilisateur » sur un VPS gratuit

Mise en œuvre du *Dossier d'architecture — VS Code personnalisé pour chaque utilisateur* (v0.1, 5 nov. 2026),
**phase 0 (POC)** : une VM, Docker, une image Data, 10 à 20 comptes de test, mesures CPU/RAM.

## 10.1 Ce qui est implémenté, décision par décision

| ID | Décision du dossier | Implémentation | Statut |
|---|---|---|---|
| D1 | code-server : vrai VS Code dans le navigateur | `infra/workspace-image/Dockerfile` : release officielle code-server épinglée (`CODE_SERVER_VERSION=4.110.0`), terminal, extensions, Git. Intégré à la plateforme (Lab et *My workspace*, bascule *VS Code / Light editor*). | ✅ |
| D2 | Orchestration par Coder OSS | **Écart assumé pour le POC** : le cycle de vie (création, démarrage, arrêt, réinitialisation, arrêt automatique, API) est assuré directement par le *Workspace Service* via Docker. Voir §10.2. | ⚠️ à arbitrer |
| D3 | Couche interne « Workspace Service » | La plateforme n'appelle **que** l'API interne : `ensure` (create/start), `stop`, `restart`, `reset-settings`, `state`, liste. Docker n'est connu que du driver (`services/workspace/src/drivers/`). | ✅ |
| D4 | 1 conteneur par utilisateur actif, quotas | `ldl-<ws>` : `--memory 1536m`, `--memory-reservation 256m`, `--cpus 1`, `--pids-limit 256`, `/tmp` limité à 256 Mo. | ✅ |
| D5 | Docker (POC) puis k3s | Driver Docker ; l'interface `Driver` permet d'ajouter un driver Kubernetes en phase 1. | ✅ POC |
| D6 | Arrêt après 30 min d'inactivité, volume conservé | Activité = ouverture, labs, terminal, trafic VS Code (WebSocket). Arrêt automatique (`WORKSPACE_IDLE_MINUTES`), réveil transparent à la visite suivante. Filet optionnel : `CODE_SERVER_IDLE_MINUTES`. | ✅ |
| D7 | 1 volume par utilisateur + sauvegarde vers stockage objet | `/srv/learndbt/workspaces/<ws>/home` monté en `/workspace` ; `infra/deploy/backup.sh` (SQLite cohérent + archives des volumes, rétention 7 j, copie `rclone` optionnelle vers OCI Object Storage / S3). | ✅ |
| D8 | 3 niveaux de personnalisation | Voir §10.3. | ✅ |
| D9 | Image unique, extensions dans `/opt/extensions` | Extensions installées hors du volume (risque R3). Un conteneur créé depuis une ancienne image est **recréé à son prochain démarrage** : les mises à jour atteignent tout le monde sans toucher aux fichiers. | ✅ |
| D10 | DuckDB local, datasets partagés en lecture seule | DuckDB par lab (`northwind_dev.duckdb`), jeu de données fourni par le template ; PostgreSQL partagé : non nécessaire au POC. | ✅ |
| D11 | Hébergement POC : GCP (crédit) ou Oracle | Script et guide pour **Oracle Always Free (ARM)**, valables sur tout VPS Ubuntu (GCP inclus). Image multi-architecture amd64/arm64. | ✅ |
| D12 | Portabilité (images, Terraform, Helm) | Images construites depuis le dépôt, `docker compose`, aucun service propriétaire. Terraform/Helm : phase 1 (k3s). | ✅ POC |
| D13 | Prometheus, Grafana, Loki, bouton « Réinitialiser », alertes | `/metrics` Prometheus (protégé par jeton), profil `monitoring` (Prometheus + node-exporter + Grafana avec tableau de bord provisionné), page *Administration → Workspaces*, boutons *Restart* / *Reset settings*. Loki et alertes de budget : phase 1 (trop lourds pour la VM gratuite). | ✅ partiel |
| D14 | Non privilégiés, réseau isolé, quotas, pas de `docker.sock` en production | Utilisateur 1000, `--cap-drop ALL`, `no-new-privileges`, racine en lecture seule, **aucun réseau** (`--network none` : ni Internet, ni accès aux autres conteneurs ; VS Code est joint par un socket Unix dans un dossier propre à chaque apprenant), quotas. `docker.sock` monté **uniquement** dans le Workspace Service (accepté pour le POC, risque R7). | ✅ POC |
| E8 | Accès formateur | Rôle `trainer` : voit les apprenants et ouvre leur VS Code (*Users → Open environment*). Chaque accès apparaît dans l'activité de l'apprenant. Niveau retenu : accès complet en écriture. | ✅ |

## 10.2 Pourquoi pas Coder OSS dans ce POC (D2)

Le dossier propose Coder OSS avec le statut *Proposé*. Pour un POC sur **une** VM gratuite, j'ai retenu un
cycle de vie géré par le Workspace Service :

- **Ressources** : Coder ajoute son serveur et une base PostgreSQL sur une VM déjà partagée par 10 à 20 environnements.
- **Intégration** : afficher le VS Code d'un workspace Coder dans la plateforme demande de gérer l'authentification
  Coder (comptes, jetons, cookies d'application, sous-domaines génériques). Ici, la plateforme signe elle-même un jeton
  court et le proxy du Workspace Service suffit.
- **Licence et périmètre** (risque R1) : rien à vérifier tant que Coder n'est pas utilisé.
- **Réversibilité** (D3) : l'API interne est exactement celle du schéma cible (*create, start, stop, reset*). Un driver
  `coder` pourra appeler l'API REST de Coder et appliquer un template Terraform sans changer la plateforme.

**À trancher en phase 1** : si le passage à k3s, l'autoscaling et les templates multiples justifient Coder, on
ajoute un driver Coder ; sinon on écrit un driver Kubernetes direct.

## 10.3 Personnalisation de VS Code (3 niveaux)

| Niveau | Contenu | Où |
|---|---|---|
| 1. Commun à tous | Python 3.12, dbt Core 1.x, DuckDB, pandas, Git, utilitaire `sql`, code-server, extensions (`extensions.txt`) | Image `learndbt-workspace` (`/opt/extensions`, `/opt/defaults`) |
| 2. Défauts du cours | **Imposés** (`machine-settings.json`, réécrits à chaque démarrage : autosave, exclusions, télémétrie off, chat IA masqué…) et **libres** (`settings.json`, snippets dbt : copiés une seule fois) | `infra/workspace-image/defaults/`, appliqués par `start.sh` |
| 3. Propre à l'utilisateur | `USER_NAME`, `USER_EMAIL`, `COURSE`, `LEVEL` (identité Git, README d'accueil), fichiers, réglages modifiés | Volume persistant + variables injectées par le Workspace Service |

La séparation imposé / libre règle le piège R4 : une mise à jour des réglages imposés s'applique au redémarrage
suivant, sans écraser les choix de l'apprenant. *Reset settings* archive les réglages libres et revient aux défauts.

Avant d'ajouter une extension, vérifiez qu'elle existe sur Open VSX (risque R2) :

```bash
bash infra/workspace-image/check-extensions.sh
```

## 10.4 Mesures du POC (recette automatisée)

Script : `services/workspace/scripts/poc-acceptance.ts`. Il crée des environnements par l'API, mesure le temps de
démarrage, vérifie la persistance, monte en charge, mesure RAM/CPU et l'arrêt automatique, puis écrit un rapport Markdown.

```bash
sudo docker compose exec workspace npx tsx services/workspace/scripts/poc-acceptance.ts --sessions 10,20 --idle-check
```

Le contrôle de l'arrêt automatique attend le délai configuré : pour le tester vite, mettez temporairement
`WORKSPACE_IDLE_MINUTES=2` dans `.env`, puis appliquez avec `docker compose up -d`.

**Résultats obtenus pendant le développement** (machine de test 4 cœurs / 15 Go, x86) :

| Critère | Mesure | Résultat |
|---|---|---|
| 1. Création par API < 30 s | 0,8 s (création + VS Code prêt) ; réveil après arrêt 1,2 s | ✅ |
| 2. Arrêt / redémarrage | fichier et réglage personnel VS Code conservés | ✅ |
| 3. 10 puis 20 sessions | démarrage moyen 2,0 s, max 2,4 s ; **≈ 40 Mo de RAM par VS Code au repos** ; 760 Mo pour 20 sessions ; CPU total ≤ 50 % pendant les démarrages | ✅ |
| 4. Arrêt automatique | conteneur arrêté après le délai (2 min en test), réveil transparent | ✅ |
| 5. Image reproductible | Dockerfile versionné, code-server et dbt épinglés | ✅ |
| 6. Accès formateur | rôle `trainer`, accès tracé | ✅ |

> Ces chiffres sont mesurés **au repos**. Un `dbt build` ou un notebook pandas consomme bien davantage, d'où le quota
> de 1,5 Go par environnement. Relevez `docker stats` ou le tableau de bord Grafana pendant une vraie séance avant de
> dimensionner la phase 1.
>
> Limite de l'environnement de développement : GitHub et Open VSX y étaient bloqués. L'image de test utilisait donc
> code-server installé via npm et ne contenait aucune extension. La construction du `Dockerfile` officiel (release
> GitHub + extensions Open VSX) se valide à la première exécution de `bootstrap.sh` sur la VM.

## 10.5 Déploiement sur Oracle Cloud Always Free (≈ 30 minutes)

> Vérifiez le quota actuel sur la page officielle d'Oracle avant de créer la VM : le dossier note que l'offre ARM
> pourrait être passée de 4 OCPU / 24 Go à 2 OCPU / 12 Go. Les deux suffisent pour 10 à 20 sessions.

### 1. Créer la VM

1. Créez un compte sur cloud.oracle.com. Une carte bancaire est demandée pour vérification, sans débit pour les ressources *Always Free*.
   Choisissez votre **région d'origine** avec soin : elle ne peut plus être changée.
2. Allez dans *Compute → Instances → Create instance*.
   - **Image** : Canonical Ubuntu 22.04 ou 24.04.
   - **Shape** : *Ampere* → `VM.Standard.A1.Flex`, avec le maximum *Always Free* proposé (par exemple 4 OCPU / 24 Go).
   - **SSH** : téléchargez la clé privée (ou collez votre clé publique).
   - **Réseau** : laissez « Assign a public IPv4 address » coché.
3. Si vous obtenez « Out of capacity », réessayez plus tard ou changez de *Availability Domain* (risque R5).
4. Notez l'**IP publique** de la VM.

### 2. Ouvrir les ports 80 et 443 dans Oracle

1. Allez dans *Networking → Virtual Cloud Networks →* votre VCN → *Security Lists → Default Security List*.
2. Cliquez sur *Add Ingress Rules* et ajoutez deux règles :
   - Source `0.0.0.0/0`, protocole TCP, port **80** ;
   - Source `0.0.0.0/0`, protocole TCP, port **443**.

Le pare-feu interne de la VM (iptables) est ouvert automatiquement par le script.

### 3. Faire pointer le sous-domaine (Namecheap)

Selon qui gère le DNS de votre domaine :

- **DNS géré par l'hébergement** (nameservers `dns1/dns2.namecheaphosting.com`) : *cPanel → Zone Editor → + A Record*, nom `labs.votresite.com`, adresse = IP de la VM.
- **Namecheap BasicDNS** : *Advanced DNS → Add New Record*, type **A Record**, hôte `labs`, valeur = IP de la VM.

### 4. Installer la plateforme

Connectez-vous à la VM :

```bash
ssh -i cle-oracle.key ubuntu@IP_DE_LA_VM
```

Récupérez le script d'installation (dépôt public). Si le dépôt est privé, clonez-le avec un jeton GitHub et lancez
`REPO_URL=https://<jeton>@github.com/anass771/learndbtlabs.git sudo -E bash bootstrap.sh …` :

```bash
curl -fsSLO https://raw.githubusercontent.com/anass771/learndbtlabs/claude/gifted-cray-kmjdak/infra/deploy/bootstrap.sh
```

Lancez l'installation avec votre domaine et votre email :

```bash
sudo bash bootstrap.sh labs.votresite.com vous@votresite.com
```

Le script installe Docker, ajoute 4 Go de swap, ouvre les ports, clone le dépôt et génère les secrets (`.env`).
Il crée ensuite le réseau isolé, construit l'image VS Code + dbt (multi-arch), démarre les services et obtient
le certificat HTTPS.

### 5. Créer votre compte administrateur

Inscrivez-vous sur `https://labs.votresite.com/register`, puis donnez-vous les droits administrateur :

```bash
sudo bash /opt/learndbtlabs/infra/deploy/make-admin.sh vous@votresite.com
```

Pour un formateur, même commande avec le rôle `trainer` :

```bash
sudo bash /opt/learndbtlabs/infra/deploy/make-admin.sh formateur@votresite.com trainer
```

### 6. Exploitation

| Action | Commande |
|---|---|
| Mettre à jour | `sudo bash /opt/learndbtlabs/infra/deploy/update.sh` |
| Sauvegarder | `sudo bash /opt/learndbtlabs/infra/deploy/backup.sh` (ou la ligne cron affichée par le script) |
| Logs | `cd /opt/learndbtlabs && sudo docker compose logs -f --tail 100` |
| Supervision | `sudo docker compose --profile monitoring up -d`, puis un tunnel SSH vers Grafana (`-L 3000:localhost:3000`) |
| Environnements | *Administration → Workspaces* (état, RAM, CPU, arrêt, redémarrage, réinitialisation) |

**Alternative GCP (D11)** : le crédit d'essai permet une `e2-standard-4` (x86) pendant la période d'essai. La
procédure est identique : Ubuntu 24.04, règles de pare-feu VPC 80/443, puis `bootstrap.sh`. L'instance
gratuite permanente `e2-micro` est trop petite pour ce POC.

## 10.6 Risques suivis

| Risque | Mesure en place |
|---|---|
| R3 volume qui masque l'image | Extensions et défauts sous `/opt` |
| R4 mises à jour des défauts non propagées | Réglages imposés réécrits à chaque démarrage, recréation sur nouvelle image |
| R5 capacité / suppression des VM Oracle | Sauvegarde quotidienne + copie distante ; procédure identique sur GCP |
| R6 CPU en rafale | Quota 1 CPU / environnement, CPU visible dans Grafana et *Workspaces* |
| R7 `docker.sock` | Monté dans le seul Workspace Service, jamais exposé aux apprenants ; phase 1 : k3s avec droits limités |
| R8 code malveillant | Non-root, sans capacités, racine en lecture seule, réseau sans Internet, quotas ; phase 1 : gVisor / Kata |
