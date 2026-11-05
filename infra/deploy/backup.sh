#!/usr/bin/env bash
# Sauvegarde (décision D7) : base de la plateforme + volumes des apprenants.
#   sudo bash infra/deploy/backup.sh
# Copie distante optionnelle vers un stockage objet (OCI Object Storage, S3, Backblaze…) avec rclone :
#   BACKUP_REMOTE=oci:learndbt-backups sudo -E bash infra/deploy/backup.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a
DEST=/srv/learndbt/backups
KEEP_DAYS="${KEEP_DAYS:-7}"
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$DEST"

# Base SQLite : copie cohérente (VACUUM INTO) même pendant l'utilisation.
docker compose exec -T api node --input-type=module -e "
import { DatabaseSync } from 'node:sqlite';
new DatabaseSync('/data/learndbt.sqlite').exec(\"VACUUM INTO '/data/backup.sqlite'\");"
docker compose cp api:/data/backup.sqlite "$DEST/learndbt-$STAMP.sqlite"
docker compose exec -T api rm -f /data/backup.sqlite

# Workspaces : fichiers + historique ; les bases DuckDB et dossiers générés sont recréables, donc exclus.
tar -C "$(dirname "$WORKSPACE_DATA_DIR")" -czf "$DEST/workspaces-$STAMP.tar.gz" \
  --exclude='*.duckdb' --exclude='*.duckdb.wal' --exclude='target' --exclude='dbt_packages' --exclude='logs' \
  "$(basename "$WORKSPACE_DATA_DIR")"

find "$DEST" -type f -mtime +"$KEEP_DAYS" -delete
if [ -n "${BACKUP_REMOTE:-}" ] && command -v rclone >/dev/null; then
  rclone copy "$DEST" "$BACKUP_REMOTE" --max-age 25h
fi
echo "Sauvegarde OK : $DEST ($(du -sh "$DEST" | cut -f1))"
