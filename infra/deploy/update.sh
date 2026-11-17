#!/usr/bin/env bash
# Mise à jour : code, image des workspaces et services. Les environnements des apprenants
# passent automatiquement sur la nouvelle image à leur prochain démarrage (fichiers conservés).
#   sudo bash infra/deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
git pull --ff-only
# Folder of the learners' VS Code sockets (since the isolation of 17/11: workspace containers have no network).
mkdir -p "${WORKSPACE_SOCKET_DIR:-/srv/learndbt/sockets}"
docker build -f infra/workspace-image/Dockerfile -t learndbt-workspace:latest .
docker compose up -d --build
docker image prune -f >/dev/null
echo "Mise à jour terminée."
