#!/usr/bin/env bash
# LearnDBT Labs — installation complète sur une VM Linux (amd64 ou arm64).
# Prévu pour Ubuntu 22.04/24.04 et Debian 12/13 (Oracle Cloud Always Free ARM, Google Cloud, tout VPS).
#
#   sudo bash infra/deploy/bootstrap.sh labs.mondomaine.com moi@mondomaine.com
#
# Idempotent : peut être relancé sans risque (ne régénère pas les secrets existants).
set -euo pipefail

DOMAIN="${1:-}"; EMAIL="${2:-}"
REPO_URL="${REPO_URL:-https://github.com/anass771/learndbtlabs.git}"
BRANCH="${BRANCH:-claude/gifted-cray-kmjdak}"
APP_DIR="${APP_DIR:-/opt/learndbtlabs}"
DATA_DIR="${DATA_DIR:-/srv/learndbt/workspaces}"

say() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Lancer avec sudo."
[ -n "$DOMAIN" ] && [ -n "$EMAIL" ] || die "Usage : sudo bash bootstrap.sh <domaine> <email>   (ex. labs.mondomaine.com moi@mondomaine.com)"

say "Paquets système"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates openssl iptables-persistent >/dev/null || apt-get install -y -qq git curl ca-certificates openssl >/dev/null

say "Docker"
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi
systemctl enable --now docker >/dev/null

free_gb() { df -BG --output=avail "${1:-/}" | tail -1 | tr -dc '0-9'; }
total_gb=$(df -BG --output=size / | tail -1 | tr -dc '0-9')

say "Espace disque (${total_gb} Go au total, $(free_gb) Go libres)"
# Image VS Code + dbt ≈ 3 Go, plus les couches de construction et les services : il faut de la marge.
if [ "$(free_gb)" -lt 12 ] && ! docker image inspect learndbt-workspace:latest >/dev/null 2>&1; then
  docker builder prune -af >/dev/null 2>&1 || true
  [ "$(free_gb)" -ge 12 ] || die "Disque trop petit : $(free_gb) Go libres, 12 Go minimum (30 à 50 Go recommandés).
  Agrandissez le disque de la VM (GCP : Compute Engine → Disques → Modifier la taille → 50 Go),
  redémarrez la VM (sudo reboot), puis relancez cette même commande."
fi

say "Mémoire d'échange — absorbe les pics des builds dbt"
if ! swapon --show | grep -q .; then
  # 4 Go si le disque le permet, 2 Go sinon (le swap occupe de la place sur le disque).
  if [ "$total_gb" -ge 30 ]; then swap=4G; else swap=2G; fi
  fallocate -l "$swap" /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Pare-feu de la VM (ports 80 et 443)"
# Certaines images (Ubuntu d'Oracle Cloud) bloquent tout sauf SSH via iptables : on ouvre 80/443 AVANT la
# première règle REJECT. Ailleurs (GCP, Debian, la plupart des VPS) la chaîne est vide et rien n'est bloqué.
if command -v iptables >/dev/null; then
  reject_line=$(iptables -L INPUT --line-numbers -n 2>/dev/null | awk '$2=="REJECT"{print $1; exit}')
  if [ -n "$reject_line" ]; then
    for port in 443 80; do
      iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null \
        || iptables -I INPUT "$reject_line" -p tcp --dport "$port" -m state --state NEW -j ACCEPT
    done
    command -v netfilter-persistent >/dev/null && netfilter-persistent save >/dev/null 2>&1 || true
  fi
fi
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
echo "ℹ Ouvrez aussi 80/443 chez l'hébergeur : GCP = cases « Autoriser HTTP/HTTPS » de la VM ; Oracle = « Security List » du VCN."

say "Code de la plateforme"
if [ ! -d "$APP_DIR/.git" ]; then git clone -b "$BRANCH" "$REPO_URL" "$APP_DIR"; else git -C "$APP_DIR" pull --ff-only; fi
cd "$APP_DIR"

say "Configuration (.env)"
if [ ! -f .env ]; then
  cat > .env <<EOF
DOMAIN=$DOMAIN
ACME_EMAIL=$EMAIL
WORKSPACE_SECRET=$(openssl rand -hex 32)
METRICS_TOKEN=$(openssl rand -hex 24)
GRAFANA_PASSWORD=$(openssl rand -hex 12)
WORKSPACE_DATA_DIR=$DATA_DIR
WORKSPACE_IDLE_MINUTES=30
WORKSPACE_MEMORY=1536m
WORKSPACE_CPUS=1
COOKIE_SECURE=true
SEED_DEMO=false
# Emails (fill in, then: sudo docker compose up -d)
SMTP_HOST=
SMTP_PORT=465
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM=
MAIL_REPLY_TO=
ADMIN_NOTIFY_EMAIL=
EOF
  chmod 600 .env
fi
grep -q '^METRICS_TOKEN=' .env && grep '^METRICS_TOKEN=' .env | cut -d= -f2- > infra/monitoring/metrics_token && chmod 644 infra/monitoring/metrics_token

say "Réseau isolé des workspaces et dossier des données"
docker network inspect ldl-sandbox >/dev/null 2>&1 || docker network create --internal --label learndbt=sandbox ldl-sandbox >/dev/null
mkdir -p "$DATA_DIR" /srv/learndbt/backups

say "Image des workspaces (VS Code + dbt + DuckDB) — 5 à 15 min la première fois"
docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace:latest .

say "Démarrage de la plateforme"
docker compose up -d --build

say "Vérification"
for i in $(seq 1 60); do
  if docker compose exec -T api node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>r.json()).then(j=>process.exit(j.ok&&j.workspace.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then ok=1; break; fi
  sleep 5
done
[ "${ok:-0}" = 1 ] || die "La plateforme ne répond pas : docker compose logs --tail 50"

cat <<EOF

✅ LearnDBT Labs est en ligne : https://$DOMAIN
   (le certificat HTTPS est obtenu automatiquement dès que le DNS pointe vers cette VM)

Étapes suivantes :
  1. Créez votre compte sur https://$DOMAIN/register
  2. Donnez-vous les droits administrateur :
       sudo bash $APP_DIR/infra/deploy/make-admin.sh votre@email.com
  3. Sauvegarde quotidienne (recommandé) :
       echo "17 3 * * * root bash $APP_DIR/infra/deploy/backup.sh" | sudo tee /etc/cron.d/learndbt-backup
  4. Supervision (optionnel) : cd $APP_DIR && sudo docker compose --profile monitoring up -d
     puis ssh -L 3000:localhost:3000 ubuntu@<ip> → http://localhost:3000 (admin / mot de passe GRAFANA_PASSWORD dans .env)
EOF
