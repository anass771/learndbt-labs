#!/usr/bin/env bash
# Vérifie l'isolation des conteneurs apprenants EN COURS D'EXÉCUTION (à lancer sur la VM, après avoir ouvert
# VS Code avec au moins 2 comptes de test) :
#   sudo bash infra/deploy/test-isolation.sh
# Chaque ligne affiche ✅ ou ❌. Le script ne modifie rien (il crée puis supprime un fichier témoin).
set -uo pipefail
pass=0; fail=0
ok() { echo "   ✅ $1"; pass=$((pass+1)); }
ko() { echo "   ❌ $1"; fail=$((fail+1)); }
check() { if eval "$2"; then ok "$1"; else ko "$1"; fi; }

mapfile -t CS < <(docker ps --filter label=learndbt.workspace --format '{{.Names}}')
if [ "${#CS[@]}" -lt 2 ]; then
  echo "Il faut au moins 2 workspaces en cours d'exécution (ouvre VS Code avec 2 comptes). Trouvés : ${#CS[@]}"
  exit 2
fi
echo "Workspaces testés : ${CS[*]}"

for c in "${CS[@]}"; do
  echo
  echo "• $c"
  check "aucun réseau (NetworkMode = none)"            '[ "$(docker inspect -f "{{.HostConfig.NetworkMode}}" "$c")" = none ]'
  check "aucun port publié sur la VM"                   '[ "$(docker inspect -f "{{len .NetworkSettings.Ports}}" "$c")" = 0 ]'
  check "pas de mode privilégié"                        '[ "$(docker inspect -f "{{.HostConfig.Privileged}}" "$c")" = false ]'
  check "toutes les capacités Linux retirées"           'docker inspect -f "{{.HostConfig.CapDrop}}" "$c" | grep -q ALL'
  check "système de fichiers racine en lecture seule"   '[ "$(docker inspect -f "{{.HostConfig.ReadonlyRootfs}}" "$c")" = true ]'
  check "exactement 2 montages (/workspace et /run/ide)" '[ "$(docker inspect -f "{{range .Mounts}}{{.Destination}} {{end}}" "$c" | tr " " "\n" | grep -v "^$" | sort | tr "\n" " ")" = "/run/ide /workspace " ]'
  check "pas de socket Docker dans le conteneur"        'docker exec "$c" test ! -e /var/run/docker.sock'
  check "utilisateur non administrateur (uid 1000)"     '[ "$(docker exec "$c" id -u)" = 1000 ]'
  check "une seule interface réseau (lo)"               '[ "$(docker exec "$c" sh -c "tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d \" \"")" = lo ]'
  check "Internet inaccessible"                         '! docker exec "$c" timeout 4 bash -c "exec 3<>/dev/tcp/1.1.1.1/443" 2>/dev/null'
  check "le dossier /run/ide ne contient que son socket" '[ "$(docker exec "$c" ls /run/ide)" = ide.sock ]'
  if docker exec "$c" which curl >/dev/null 2>&1; then
    check "VS Code répond sur son socket (/healthz)"     '[ "$(docker exec "$c" curl -s --unix-socket /run/ide/ide.sock -o /dev/null -w "%{http_code}" http://localhost/healthz)" = 200 ]'
  else
    echo "   (curl absent de l'image : test /healthz ignoré)"
  fi
done

echo
echo "• Entre apprenants"
tag=".iso-test-$RANDOM$RANDOM"
for a in "${CS[@]}"; do
  docker exec "$a" touch "/workspace/$tag" 2>/dev/null
  for b in "${CS[@]}"; do
    [ "$a" = "$b" ] && continue
    check "$b ne voit pas le fichier témoin de $a"        '[ -z "$(docker exec "$b" find / -xdev -name "$tag" 2>/dev/null)" ]'
  done
  docker exec "$a" rm -f "/workspace/$tag" 2>/dev/null
done
check "aucun port 13337 ouvert sur la VM"               '! (ss -ltn 2>/dev/null | grep -q ":13337 ")'

echo
echo "Résultat : $pass réussis, $fail échecs."
[ "$fail" -eq 0 ]
