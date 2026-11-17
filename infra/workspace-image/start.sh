#!/usr/bin/env bash
# LearnDBT Labs — démarrage d'un workspace (niveaux 2 et 3 de personnalisation).
#   Niveau 1 : l'image (outils, extensions dans /opt/extensions, défauts dans /opt/defaults).
#   Niveau 2 : défauts du cours — imposés (réécrits à chaque démarrage) ou libres (copiés une fois).
#   Niveau 3 : l'utilisateur — volume /workspace + variables USER_NAME, COURSE, LEVEL.
# Les chemins sont paramétrables pour pouvoir lancer le même script hors conteneur (développement).
set -euo pipefail

WORKSPACE_DIR="${WORKSPACE_DIR:-/workspace}"
DEFAULTS_DIR="${DEFAULTS_DIR:-/opt/defaults}"
EXTENSIONS_DIR="${EXTENSIONS_DIR:-/opt/extensions}"
export HOME="${HOME:-$WORKSPACE_DIR/.home}"
DATA="$HOME/.local/share/code-server"
USER_DIR="$DATA/User"
mkdir -p "$USER_DIR/snippets" "$DATA/Machine" "$WORKSPACE_DIR/labs" "$EXTENSIONS_DIR" 2>/dev/null || mkdir -p "$USER_DIR/snippets" "$DATA/Machine" "$WORKSPACE_DIR/labs"

# Imposés : toujours réécrits, pour que les mises à jour de la plateforme s'appliquent (R4).
cp "$DEFAULTS_DIR/machine-settings.json" "$DATA/Machine/settings.json"

# Libres : copiés uniquement s'ils n'existent pas, pour préserver les choix de l'apprenant.
[ -f "$USER_DIR/settings.json" ] || cp "$DEFAULTS_DIR/settings.json" "$USER_DIR/settings.json"
for f in "$DEFAULTS_DIR"/snippets/*.json; do
  [ -e "$f" ] || continue
  [ -f "$USER_DIR/snippets/$(basename "$f")" ] || cp "$f" "$USER_DIR/snippets/"
done

# Identité Git de l'apprenant (sans écraser un choix existant).
if [ -n "${USER_NAME:-}" ] && command -v git >/dev/null && ! git config --global user.name >/dev/null 2>&1; then
  git config --global user.name "$USER_NAME"
  git config --global user.email "${USER_EMAIL:-learner@learndbt.local}"
fi

# Page d'accueil personnalisée du workspace (régénérée à chaque démarrage).
cat > "$WORKSPACE_DIR/README.md" <<EOF
# Bienvenue ${USER_NAME:-} 👋

- **Parcours** : ${COURSE:-dbt Analytics Engineer}
- **Niveau** : ${LEVEL:-—}

Chaque lab démarré depuis la plateforme crée son propre dossier dans \`labs/<lab-id>/\`
(projet dbt + base DuckDB). Ouvrez un terminal (menu ☰ → Terminal → New Terminal) puis :

\`\`\`bash
cd labs/<lab-id>
dbt build
sql "select * from raw.orders limit 5"
\`\`\`

Vos fichiers et vos réglages sont conservés entre les sessions. L'environnement s'arrête
après ${IDLE_STOP_MINUTES:-30} minutes d'inactivité et redémarre automatiquement à votre retour.
EOF

# En production, VS Code (sans mot de passe) n'écoute QUE sur un socket Unix dans un dossier monté dans ce seul conteneur,
# qui n'a pas de réseau : un autre apprenant ne peut pas l'atteindre. Hors conteneur (développement) : un port local.
if [ -n "${IDE_SOCKET:-}" ]; then
  rm -f "$IDE_SOCKET"
  listen=(--socket "$IDE_SOCKET" --socket-mode 666)
else
  listen=(--bind-addr "${IDE_BIND:-127.0.0.1:13337}")
fi
args=(
  "${listen[@]}"
  --auth none
  --user-data-dir "$DATA"
  --extensions-dir "$EXTENSIONS_DIR"
  --disable-telemetry
  --disable-update-check
  --disable-workspace-trust
  --disable-getting-started-override
)
# Arrêt par code-server lui-même : désactivé par défaut, le Workspace Service gère l'inactivité
# (il voit aussi le terminal et l'éditeur léger). Filet de sécurité optionnel.
if [ "${CODE_SERVER_IDLE_MINUTES:-0}" -gt 0 ]; then
  args+=(--idle-timeout-seconds "$(( CODE_SERVER_IDLE_MINUTES * 60 ))")
fi
exec code-server "${args[@]}" "$WORKSPACE_DIR"
