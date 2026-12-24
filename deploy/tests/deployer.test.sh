#!/usr/bin/env bash
# Éprouve deployer.sh sans VM : vrai dépôt Git temporaire, mais docker, systemctl, nginx et curl
# sont simulés. Prouve la logique (refus, bascule, retour arrière), pas l'intégration système.
set -euo pipefail
ici=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d "${TMPDIR:-/tmp}/lunea-deployer.XXXXXX")
export T LUNEA_CLONE=$T/clone LUNEA_ETAT=$T/etat LUNEA_ETC=$T/etc LUNEA_PAUSE=0
mkdir -p "$T/bin" "$T/etat" "$T/etc/nginx/sites-available" "$T/etc/nginx/sites-enabled" "$T/etc/systemd/system" "$T/images"
: > "$T/malades"

simuler() { cat > "$T/bin/$1"; chmod +x "$T/bin/$1"; }
simuler id <<'S'
#!/bin/sh
echo 0
S
simuler nginx <<'S'
#!/bin/sh
[ ! -e "$T/nginx-casse" ] || ! grep -qs "$(cat "$T/nginx-casse")" "$T"/etc/nginx/sites-enabled/*
S
# Le « service » lit la version active et note le SHA qui tourne.
simuler systemctl <<'S'
#!/usr/bin/env bash
for a in "$@"; do case $a in lunea-*) e=${a#lunea-}; e=${e%.service} ;; esac; done
case "$1" in
  restart) sed -n 's/^LUNEA_SHA=//p' "$T/etat/$e/actuelle/version.env" > "$T/tourne-$e" ;;
  disable) rm -f "$T/tourne-$e" ;;
esac
S
# Images connues : un fichier par SHA. L'empreinte fictive est le SHA complété à 64 caractères.
simuler docker <<'S'
#!/usr/bin/env bash
empreinte() { printf 'sha256:%s%s' "$1" 000000000000000000000000; }
ref=${*: -1}; sha=${ref##*:}; sha=${sha:0:40}
case "$1 ${2:-}" in
  'pull --quiet') [ -e "$T/images/$sha" ] ;;
  'image inspect')
    [ -e "$T/images/$sha" ] || exit 1
    case "$*" in
      *RepoDigests*) echo "ghcr.io/kaa-serpent/lunea@$(empreinte "$sha")" ;;
      *Labels*) cat "$T/images/$sha" ;;
    esac ;;
  'image rm') echo "$sha" >> "$T/images-retirees" ;;
  'ps -q') e=${*: -1}; e=${e##*lunea-}; [ ! -e "$T/tourne-$e" ] || echo "$e" ;;
  'inspect --format') if grep -qsf "$T/tourne-$3" "$T/malades" || grep -qsf "$T/tourne-$ref" "$T/malades"; then echo unhealthy; else echo healthy; fi ;;
esac
S
simuler curl <<'S'
#!/usr/bin/env bash
case "$*" in *:3000/*|*" Host: lunea."*|*https://lunea.*) e=production ;; *) e=preproduction ;; esac
[ ! -e "$T/https-casse" ] || case "$*" in *https://*) printf '<html>\n302'; exit ;; esac
[ -e "$T/tourne-$e" ] || exit 7
printf '{"status":"ok","sha":"%s"}\n\n200' "$(cat "$T/tourne-$e")"
S
if [ "$(uname)" = Darwin ]; then # flock et mv -T n'existent pas sur Mac.
  simuler flock <<'S'
#!/usr/bin/env python3
import fcntl, sys
try: fcntl.flock(int(sys.argv[-1]), fcntl.LOCK_EX | fcntl.LOCK_NB)
except OSError: sys.exit(1)
S
  simuler mv <<'S'
#!/usr/bin/env python3
import os, sys
os.replace(sys.argv[-2], sys.argv[-1])
S
fi
export PATH="$T/bin:$PATH"

# Dépôt fictif : quatre commits sur main, un sur pwa.
export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@exemple.invalid GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@exemple.invalid
git init -q -b main "$T/origine"
mkdir -p "$T/origine/deploy/vm"
cp "$ici/compose.prod.yaml" "$T/origine/deploy/"; cp "$ici"/vm/* "$T/origine/deploy/vm/"
valider() { git -C "$T/origine" add -A; git -C "$T/origine" commit -q --allow-empty -m "$1"; git -C "$T/origine" rev-parse HEAD; }
A=$(valider A); echo '# version B' >> "$T/origine/deploy/vm/nginx-production.conf"; B=$(valider B)
echo '# version C' >> "$T/origine/deploy/vm/nginx-production.conf"; C=$(valider C); D=$(valider D)
git -C "$T/origine" switch -q -c pwa; P=$(valider P); git -C "$T/origine" switch -q main
git clone -q "$T/origine" "$T/clone"
git -C "$T/clone" config remote.origin.url https://github.com/kaa-serpent/Lunea.git
git -C "$T/clone" config "url.$T/origine.insteadOf" https://github.com/kaa-serpent/Lunea.git
for s in "$A" "$B" "$C" "$P"; do echo "$s" > "$T/images/$s"; done

total=0
lancer() { bash "$ici/deployer.sh" "$@" > "$T/sortie" 2>&1; }
ok() { total=$((total + 1)); echo "OK  $1"; }
rate() { echo "RATÉ : $1"; cat "$T/sortie"; exit 1; }
reussit() { local n=$1; shift; lancer "$@" || rate "$n"; ok "$n"; }
refuse() { local n=$1 motif=$2; shift 2; if lancer "$@"; then rate "$n (aurait dû échouer)"; fi; grep -q "$motif" "$T/sortie" || rate "$n (motif absent : $motif)"; ok "$n"; }
tourne() { [ "$(cat "$T/tourne-$1" 2>/dev/null || true)" = "$2" ] || rate "$1 devrait exécuter « $2 »"; }

reussit 'Contrôle accepté sans version installée' --check --production
refuse 'SHA abrégé refusé' 'SHA Git complet' --deploy "${A:0:7}"
refuse 'SHA inconnu refusé' 'SHA inconnu' --deploy 0123456789012345678901234567890123456789
refuse 'Image non publiée refusée' 'image absente' --deploy "$D"
refuse 'Commit de pwa refusé en production' "n'appartient pas" --deploy "$P" --production
refuse 'Retour arrière impossible sans précédent' 'aucune version précédente' --rollback --production
echo "$A" > "$T/malades"
refuse 'Première installation malade : retirée' 'aucune version antérieure' --deploy "$A" --production
tourne production ''; [ ! -e "$T/etat/production/actuelle" ] || rate 'lien actuelle resté'
: > "$T/malades"
reussit 'Première installation' --deploy "$A" --production; tourne production "$A"
reussit 'Préproduction depuis pwa' --deploy "$P"; tourne preproduction "$P"; tourne production "$A"
reussit 'Mise à jour par empreinte' --deploy "$B" --empreinte "sha256:${B}000000000000000000000000" --production; tourne production "$B"
grep -q "LUNEA_IMAGE=ghcr.io/kaa-serpent/lunea@sha256:$B" "$T/etat/production/actuelle/version.env" || rate 'image non fixée par empreinte'
grep -q 'version B' "$T/etc/nginx/sites-available/lunea-production.conf" || rate 'nginx de B absent'
refuse 'Version plus ancienne refusée en production' 'plus ancien' --deploy "$A" --production
echo "$C" > "$T/malades"
refuse 'Conteneur malade : retour automatique' 'La précédente est remise' --deploy "$C" --production; tourne production "$B"
: > "$T/malades"
echo A > "$T/images/$C"
refuse 'Image étrangère au SHA refusée' 'ne correspond pas' --deploy "$C" --production; tourne production "$B"
echo "$C" > "$T/images/$C"
touch "$T/https-casse"
refuse 'Adresse publique en échec : signalée' "n'est pas confirmé" --deploy "$C" --production; tourne production "$B"
rm "$T/https-casse"
reussit 'Retour arrière manuel' --rollback --production; tourne production "$A"
if grep -q 'version B' "$T/etc/nginx/sites-available/lunea-production.conf"; then rate 'nginx de A non restauré'; fi
reussit 'Retour arrière annulable' --rollback --production; tourne production "$B"
echo 'version C' > "$T/nginx-casse"
refuse 'Configuration nginx invalide : retour automatique' 'La précédente est remise' --deploy "$C" --production; tourne production "$B"
if grep -q 'version C' "$T/etc/nginx/sites-available/lunea-production.conf"; then rate 'nginx de B non restauré'; fi
rm "$T/nginx-casse"
reussit 'Mise à jour suivante' --deploy "$C" --production; tourne production "$C"
if [ -e "$T/etat/production/versions/$A" ] || ! grep -q "$A" "$T/images-retirees"; then rate 'ancienne version non nettoyée'; fi
if grep -qE "$B|$C|$P" "$T/images-retirees"; then rate 'image encore utile retirée'; fi
reussit 'Même SHA : rien à faire' --deploy "$C" --production
grep -q "$B" "$T/etat/production/precedente/version.env" || rate 'version précédente perdue'
echo "$C" > "$T/malades"
refuse 'Même SHA toujours malade : échec signalé' 'toujours malade' --deploy "$C" --production
: > "$T/malades"; rm "$T/tourne-production"
reussit 'Même SHA arrêté : remis en route' --deploy "$C" --production; tourne production "$C"
reussit 'Contrôle accepté en service' --check --production
touch "$T/clone/intrus"
refuse 'Clone modifié refusé' 'contient des modifications' --check --production
rm "$T/clone/intrus"
( exec 9> "$T/etat/verrou"; flock -n 9; refuse 'Deux déploiements simultanés refusés' 'en cours' --deploy "$B" --production ); total=$((total + 1))

# Cloisonnement : la préproduction ne touche à aucun fichier de la production.
photo() { (cd "$T" && cat etc/systemd/system/lunea-production.service etc/nginx/sites-available/lunea-production.conf etat/production/actuelle/* tourne-production; readlink etat/production/actuelle etat/production/precedente etc/nginx/sites-enabled/lunea-production.conf) | cksum; }
git -C "$T/origine" switch -q pwa
sed -i.bak 's/TimeoutStartSec=120/TimeoutStartSec=121/' "$T/origine/deploy/vm/lunea.service"; rm "$T/origine/deploy/vm/lunea.service.bak"
E=$(valider E); echo "$E" > "$T/images/$E"
sed 's/test-lunea/lunea/' "$T/origine/deploy/vm/nginx-production.conf" > "$T/origine/deploy/vm/nginx-preproduction.conf"
F=$(valider F); echo "$F" > "$T/images/$F"
git -C "$T/origine" checkout -q "$E" -- deploy/vm/nginx-preproduction.conf
sed -i.bak 's/-p lunea-__ENVIRONNEMENT__/-p lunea-production/' "$T/origine/deploy/vm/lunea.service"; rm "$T/origine/deploy/vm/lunea.service.bak"
G=$(valider G); echo "$G" > "$T/images/$G"
avant=$(photo)
inchangee() { [ "$(photo)" = "$avant" ] || rate "production modifiée : $1"; ok "Production intacte après : $1"; }
reussit 'Préproduction avec une unité modifiée' --deploy "$E"; tourne preproduction "$E"; inchangee 'déploiement'
grep -q 'TimeoutStartSec=121' "$T/etc/systemd/system/lunea-preproduction.service" || rate 'unité de préproduction non mise à jour'
grep -q 'TimeoutStartSec=120' "$T/etc/systemd/system/lunea-production.service" || rate 'unité de production modifiée'
if grep -rq __ENVIRONNEMENT__ "$T/etc"; then rate 'marqueur non remplacé'; fi
reussit 'Retour arrière en préproduction' --rollback; tourne preproduction "$P"; inchangee 'retour arrière'
refuse 'nginx de préproduction visant la production refusé' 'server_name' --deploy "$F"; tourne preproduction "$P"; inchangee 'nginx refusé'
refuse 'Unité de préproduction visant la production refusée' "l'unité vise production" --deploy "$G"; tourne preproduction "$P"; inchangee 'unité refusée'
echo "$E" > "$T/malades"
refuse 'Préproduction malade : retour automatique' 'La précédente est remise' --deploy "$E"; tourne preproduction "$P"; inchangee 'préproduction malade'
: > "$T/malades"
reussit 'Déploiement après une version refusée' --deploy "$E"; tourne preproduction "$E"; inchangee 'nettoyage'
[ ! -e "$T/etat/preproduction/versions/$F" ] || rate 'version refusée non nettoyée'
echo "$total essais réussis (système simulé)."
