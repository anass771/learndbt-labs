#!/usr/bin/env bash
# Donne un rôle à un compte existant (admin par défaut ; ou trainer / learner).
#   sudo bash infra/deploy/make-admin.sh moi@exemple.com [admin|trainer|learner]
set -euo pipefail
EMAIL="${1:?Usage: make-admin.sh <email> [admin|trainer|learner]}"
ROLE="${2:-admin}"
case "$ROLE" in admin|trainer|learner) ;; *) echo "Rôle invalide : $ROLE"; exit 1 ;; esac
cd "$(dirname "$0")/../.."
docker compose exec -T -e EMAIL="$EMAIL" -e ROLE="$ROLE" api node --input-type=module -e "
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync('/data/learndbt.sqlite');
// Also activates the account (it may still be awaiting approval).
const r = db.prepare('UPDATE users SET role = ?, status = ? WHERE email = lower(?)').run(process.env.ROLE, 'active', process.env.EMAIL);
if (!r.changes) { console.error('Aucun compte avec cet email : inscrivez-vous d\'abord sur le site.'); process.exit(1); }
console.log('OK : ' + process.env.EMAIL + ' est maintenant ' + process.env.ROLE + '. Déconnectez-vous puis reconnectez-vous.');
"
