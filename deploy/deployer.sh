#!/usr/bin/env bash
# Met Lunea en service sur la VM, à partir d'une image déjà testée et publiée par la CI.
#
#   sudo bash /opt/lunea/deploy/deployer.sh --check [--production]
#   sudo bash /opt/lunea/deploy/deployer.sh --deploy <SHA> [--empreinte sha256:…] [--production]
#   sudo bash /opt/lunea/deploy/deployer.sh --rollback [--production]
#
# Sans --production, tout se passe en préproduction. --check ne change rien au service.
set -euo pipefail

DEPOT=https://github.com/kaa-serpent/Lunea.git
IMAGE=ghcr.io/kaa-serpent/lunea
# Remplaçables pour les essais de deploy/tests/deployer.test.sh uniquement.
CLONE=${LUNEA_CLONE:-/opt/lunea}
ETAT_RACINE=${LUNEA_ETAT:-/var/lib/lunea}
ETC=${LUNEA_ETC:-/etc}
PAUSE=${LUNEA_PAUSE:-2}

dire() { printf '%s\n' "$*" || true; }
echec() { printf 'ÉCHEC : %s\n' "$*" >&2 || true; exit 1; }
aide() { sed -n '4,6s/^# *//p' "$0"; exit 2; }
lire() { sed -n "s/^$2=//p" "$1/version.env"; }

# Exige un statut 200 exact (ni redirection, ni page de connexion) et le bon SHA.
sante() {
  local sha=$1 reponse; shift
  reponse=$(curl --silent --max-time 15 --write-out '\n%{http_code}' "$@") || return 1
  [ "$reponse" = "{\"status\":\"ok\",\"sha\":\"$sha\"}"$'\n\n200' ]
}
insister() {
  local essais=$1 i; shift
  for ((i = 0; i < essais; i++)); do "$@" && return 0; sleep "$PAUSE"; done
  return 1
}
# shellcheck disable=SC2329  # appelée par insister
conteneur_sain() {
  local id
  id=$(docker ps -q --filter "label=com.docker.compose.project=lunea-$ENVIRONNEMENT") || return 1
  [ -n "$id" ] && [ "$(docker inspect --format '{{.State.Health.Status}}' "$id")" = healthy ]
}
verifier() {
  local sha; sha=$(lire "$1" LUNEA_SHA)
  insister 30 conteneur_sain || { dire '  conteneur : pas « healthy »'; return 1; }
  sante "$sha" "http://127.0.0.1:$PORT/api/health" || { dire '  conteneur : mauvaise réponse'; return 1; }
  sante "$sha" -H "Host: $DOMAINE" http://127.0.0.1/api/health || { dire '  nginx de la VM : mauvaise réponse'; return 1; }
  insister 10 sante "$sha" "https://$DOMAINE/api/health" || { dire "  https://$DOMAINE : mauvaise réponse"; return 1; }
  dire "  conteneur, nginx et https://$DOMAINE sains sur $sha"
}

pointer() { ln -sfn "$1" "$ETAT/$2.tmp" && mv -Tf "$ETAT/$2.tmp" "$ETAT/$2"; }
cible() { if [ -L "$ETAT/$1" ]; then readlink "$ETAT/$1"; fi; }

# Active une version complète : configurations, puis image. Renvoie une erreur sans quitter,
# pour que l'appelant puisse revenir en arrière. Chaque ligne teste donc son résultat.
activer() {
  local v=$1
  install -m 644 "$v/nginx.conf" "$ETC/nginx/sites-available/$SITE" || return 1
  ln -sfn "$ETC/nginx/sites-available/$SITE" "$ETC/nginx/sites-enabled/$SITE" || return 1
  nginx -t -q || return 1
  install -m 644 "$v/lunea.service" "$ETC/systemd/system/$SERVICE" || return 1
  pointer "$v" actuelle || return 1
  systemctl daemon-reload || return 1
  systemctl enable --quiet "$SERVICE" || return 1
  systemctl restart "$SERVICE" || return 1
  systemctl reload nginx || return 1
}
retirer() {
  systemctl disable --now --quiet "$SERVICE" || true
  rm -f "$ETC/nginx/sites-enabled/$SITE" "$ETAT/actuelle"
  if nginx -t -q; then systemctl reload nginx || true; fi
}
# Tente $1 ; si la santé échoue, remet $2 (ou retire tout s'il n'y a rien avant).
basculer() {
  local nouvelle=$1 ancienne=$2
  # Une coupure SSH pendant la bascule ne doit pas laisser la VM entre deux versions.
  trap '' HUP INT TERM PIPE
  dire "Activation de $(lire "$nouvelle" LUNEA_SHA)"
  if activer "$nouvelle" && verifier "$nouvelle"; then return 0; fi
  if [ -z "$ancienne" ]; then
    retirer
    echec "version retirée. Première installation : aucune version antérieure à remettre."
  fi
  dire "Contrôle de santé échoué : retour à $(lire "$ancienne" LUNEA_SHA)"
  if activer "$ancienne" && verifier "$ancienne"; then
    echec "la nouvelle version n'est pas saine. La précédente est remise et vérifiée."
  fi
  echec "la nouvelle version n'est pas saine ET le retour arrière n'est pas confirmé. Intervenir maintenant."
}

controler() {
  local actuelle
  [ "$(id -u)" = 0 ] || echec 'à lancer avec sudo'
  for outil in docker nginx systemctl curl git flock; do command -v "$outil" >/dev/null || echec "$outil est absent"; done
  docker compose version >/dev/null || echec 'docker compose est absent'
  for service in docker nginx cloudflared; do systemctl is-active --quiet "$service" || echec "le service $service est arrêté"; done
  [ "$(git -C "$CLONE" config --get remote.origin.url)" = "$DEPOT" ] || echec "origine Git inattendue dans $CLONE"
  [ -z "$(git -C "$CLONE" status --porcelain)" ] || echec "$CLONE contient des modifications"
  git -C "$CLONE" fetch --quiet --prune origin || echec 'GitHub injoignable'
  [ "$(df -Pk "$ETAT_RACINE" | awk 'NR==2 {print $4}')" -ge 1048576 ] || echec "moins de 1 Gio libre"
  nginx -t -q || echec 'configuration nginx invalide'
  actuelle=$(cible actuelle)
  if [ -z "$actuelle" ]; then dire "$ENVIRONNEMENT : aucune version installée."
  elif verifier "$actuelle"; then :
  elif [ "$1" = strict ]; then echec 'la version en service est malade'
  else dire 'Attention : la version en service est malade.'; fi
  dire "Contrôles réussis ($ENVIRONNEMENT, https://$DOMAINE)."
}

# Les deux environnements partagent la VM, et ces fichiers viennent du commit déployé :
# refuser, avant toute activation, ceux qui viseraient l'autre environnement.
cloisonner() {
  local v=$1 autre=production
  [ "$ENVIRONNEMENT" = preproduction ] || autre=preproduction
  [ "$(awk '$1 == "server_name" {$1 = ""; print}' "$v/nginx.conf")" = " $DOMAINE;" ] || echec "nginx : server_name doit être $DOMAINE seulement"
  [ "$(awk '$1 == "proxy_pass" {print $2}' "$v/nginx.conf")" = "http://127.0.0.1:$PORT;" ] || echec "nginx : proxy_pass doit viser le port $PORT seulement"
  [ "$(awk '$1 == "listen" {print $2, $3}' "$v/nginx.conf")" = '127.0.0.1:80; ' ] || echec 'nginx : listen doit être 127.0.0.1:80 seulement'
  if grep -Eq "(-|/)$autre([^a-z]|\$)" "$v/lunea.service"; then echec "systemd : l'unité vise $autre"; fi
}

deployer() {
  local sha=$1 empreinte=$2 branche trouve='' reference v actuelle fichier
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || echec 'donner le SHA Git complet (40 caractères)'
  [[ -z $empreinte || $empreinte =~ ^sha256:[0-9a-f]{64}$ ]] || echec 'empreinte invalide'
  controler souple
  actuelle=$(cible actuelle)
  if [ -n "$actuelle" ] && [ "$(lire "$actuelle" LUNEA_SHA)" = "$sha" ]; then
    if verifier "$actuelle"; then dire 'Ce SHA est déjà en service.'; return 0; fi
    dire 'Ce SHA est en service mais malade : nouvelle activation.'
    trap '' HUP INT TERM PIPE
    if activer "$actuelle" && verifier "$actuelle"; then dire "RÉPARÉ : $sha en $ENVIRONNEMENT"; return 0; fi
    echec 'toujours malade après une nouvelle activation. Utiliser --rollback ou déployer un autre SHA.'
  fi

  git -C "$CLONE" cat-file -e "$sha^{commit}" 2>/dev/null || echec 'SHA inconnu du dépôt'
  for branche in $BRANCHES; do
    if git -C "$CLONE" merge-base --is-ancestor "$sha" "origin/$branche" 2>/dev/null; then trouve=$branche; fi
  done
  [ -n "$trouve" ] || echec "ce SHA n'appartient pas à : $BRANCHES"
  if [ "$ENVIRONNEMENT" = production ] && [ -n "$actuelle" ]; then
    git -C "$CLONE" merge-base --is-ancestor "$(lire "$actuelle" LUNEA_SHA)" "$sha" || echec 'ce SHA est plus ancien que la version en service : utiliser --rollback'
  fi

  # L'image est toujours exécutée par empreinte ; l'étiquette ne sert qu'à la trouver.
  if [ -z "$empreinte" ]; then
    docker pull --quiet "$IMAGE:$sha" >/dev/null || echec 'image absente : la CI a-t-elle réussi pour ce SHA ?'
    empreinte=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$IMAGE:$sha" | sed -n "s|^$IMAGE@||p" | head -n 1)
    [[ $empreinte =~ ^sha256:[0-9a-f]{64}$ ]] || echec "empreinte introuvable"
  else
    docker pull --quiet "$IMAGE@$empreinte" >/dev/null || echec 'image absente pour cette empreinte'
  fi
  reference=$IMAGE@$empreinte
  [ "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$reference")" = "$sha" ] || echec "l'image ne correspond pas à ce SHA"
  dire "Image : $reference"

  # La version garde ses propres configurations, prises dans le commit approuvé.
  v=$ETAT/versions/$sha
  install -d -m 755 "$v"
  for fichier in "compose.prod.yaml:compose.prod.yaml" "vm/nginx-$ENVIRONNEMENT.conf:nginx.conf" "vm/lunea.service:lunea.service"; do
    git -C "$CLONE" show "$sha:deploy/${fichier%%:*}" > "$v/${fichier#*:}" || echec "deploy/${fichier%%:*} absent de ce SHA"
  done
  sed "s/__ENVIRONNEMENT__/$ENVIRONNEMENT/g" "$v/lunea.service" > "$v/unite" && mv -f "$v/unite" "$v/lunea.service"
  cloisonner "$v"
  printf 'LUNEA_SHA=%s\nLUNEA_IMAGE=%s\nLUNEA_PORT=%s\n' "$sha" "$reference" "$PORT" > "$v/version.env"

  basculer "$v" "$actuelle"
  if [ -n "$actuelle" ]; then pointer "$actuelle" precedente; fi
  nettoyer
  dire "DÉPLOYÉ : $sha en $ENVIRONNEMENT"
}

revenir() {
  local actuelle precedente reference
  controler souple
  actuelle=$(cible actuelle); precedente=$(cible precedente)
  [ -n "$precedente" ] && [ -f "$precedente/version.env" ] || echec 'aucune version précédente'
  reference=$(lire "$precedente" LUNEA_IMAGE)
  docker image inspect "$reference" >/dev/null 2>&1 || docker pull --quiet "$reference" >/dev/null || echec 'image précédente introuvable'
  basculer "$precedente" "$actuelle"
  pointer "$actuelle" precedente
  dire "RETOUR ARRIÈRE FAIT : $(lire "$precedente" LUNEA_SHA) en $ENVIRONNEMENT"
}

# Ne garde que la version en service et la précédente. Aucun nettoyage global de Docker.
nettoyer() {
  local v image
  for v in "$ETAT"/versions/*; do
    [ -d "$v" ] || continue
    if [ "$v" = "$(cible actuelle)" ] || [ "$v" = "$(cible precedente)" ]; then continue; fi
    # Une version refusée avant activation n'a pas de version.env.
    image=$(lire "$v" LUNEA_IMAGE 2>/dev/null || true)
    rm -f "$v/compose.prod.yaml" "$v/nginx.conf" "$v/lunea.service" "$v/version.env" "$v/unite"
    rmdir "$v" || true
    # L'image peut encore servir à l'autre environnement.
    if [ -n "$image" ] && ! grep -rqsF "$image" "$ETAT_RACINE"/*/versions; then docker image rm "$image" >/dev/null 2>&1 || true; fi
  done
}

principal() {
  local action='' sha='' empreinte=''
  ENVIRONNEMENT=preproduction
  while [ $# -gt 0 ]; do
    case $1 in
      --check|--rollback) [ -z "$action" ] || aide; action=$1 ;;
      --deploy) [ -z "$action" ] && [ $# -ge 2 ] || aide; action=$1; sha=$2; shift ;;
      --empreinte) [ $# -ge 2 ] || aide; empreinte=$2; shift ;;
      --production) ENVIRONNEMENT=production ;;
      *) aide ;;
    esac
    shift
  done
  if [ "$ENVIRONNEMENT" = production ]; then DOMAINE=lunea.accesdiscret.fr PORT=3000 BRANCHES=main
  else DOMAINE=test-lunea.accesdiscret.fr PORT=3001 BRANCHES='main pwa'; fi
  SITE=lunea-$ENVIRONNEMENT.conf SERVICE=lunea-$ENVIRONNEMENT.service ETAT=$ETAT_RACINE/$ENVIRONNEMENT
  [ -n "$action" ] || aide
  [ "$(id -u)" = 0 ] || echec 'à lancer avec sudo'
  install -d -m 755 "$ETAT/versions"
  exec 9> "$ETAT_RACINE/verrou"
  flock -n 9 || echec 'un autre déploiement est en cours'
  case $action in
    --check) controler strict ;;
    --deploy) deployer "$sha" "$empreinte" ;;
    --rollback) revenir ;;
  esac
}
# Bash a lu tout le fichier avant cette ligne : le modifier pendant l'exécution est sans effet.
principal "$@"; exit
