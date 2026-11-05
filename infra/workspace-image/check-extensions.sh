#!/usr/bin/env bash
# Vérifie que chaque extension de extensions.txt existe sur Open VSX (risque R2).
set -u
cd "$(dirname "$0")"
status=0
while read -r ext; do
  [[ -z "$ext" || "$ext" == \#* ]] && continue
  ns="${ext%%.*}"; name="${ext#*.}"
  code=$(curl -s -o /dev/null -w '%{http_code}' "https://open-vsx.org/api/$ns/$name")
  if [[ "$code" == "200" ]]; then echo "OK       $ext"; else echo "MISSING  $ext (HTTP $code)"; status=1; fi
done < extensions.txt
exit $status
