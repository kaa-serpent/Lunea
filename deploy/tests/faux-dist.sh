#!/usr/bin/env bash
# Crée un dist/ fictif et minimal, pour tester nginx sans construire l'application.
set -euo pipefail
racine=${1:?dossier à créer}
mkdir -p "$racine/app" "$racine/_expo/static/js/web" "$racine/assets"
echo '<!doctype html><html lang="fr"><title>Présentation fictive</title></html>' > "$racine/index.html"
echo '<!doctype html><html lang="fr"><title>Application fictive</title></html>' > "$racine/app/index.html"
echo '{"name":"Fictif"}' > "$racine/manifest.webmanifest"
echo '// fictif' > "$racine/sw.js"
echo '// fictif' > "$racine/sw-reminders.js"
script="$racine/_expo/static/js/web/index-0123456789abcdef.js"
for i in $(seq 1 400); do echo "console.log('fictif $i');"; done > "$script"
gzip -9 -k -n -f "$script"
printf 'police fictive' > "$racine/assets/police.0123456789abcdef.ttf"
