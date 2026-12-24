#!/usr/bin/env bash
# Éprouve l'image exacte à publier, avec les protections de compose.prod.yaml. Exige Docker et Node.
#   deploy/tests/image.test.sh <image> <SHA>
set -euo pipefail
image=${1:?image} sha=${2:?SHA}
ici=$(cd "$(dirname "$0")/.." && pwd)
LUNEA_ESSAI=$(mktemp -d "${TMPDIR:-/tmp}/lunea-image.XXXXXX")
LUNEA_NODE=$(sed -n 's/^FROM \(node:[^ ]*\) AS dependances$/\1/p' "$ici/../Dockerfile")
export LUNEA_ESSAI LUNEA_NODE LUNEA_IMAGE=$image LUNEA_PORT=3000
compose() { docker compose -p lunea-essai -f "$ici/compose.prod.yaml" "$@"; }
essai() { compose -f "$ici/tests/compose.test.yaml" "$@"; }
trap 'essai logs --tail 40 || true; essai down --timeout 3 || true; docker rm -f lunea-sans-reseau >/dev/null 2>&1 || true' EXIT
sain() {
  for _ in $(seq 1 40); do
    [ "$(docker inspect --format '{{.State.Health.Status}}' "$1")" != healthy ] || return 0
    sleep 1
  done
  docker logs "$1"; echo "$1 n'est pas « healthy »"; return 1
}

echo '--- Identité et taille'
[ "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")" = "$sha" ]
[ "$(docker image inspect --format '{{.Config.User}}' "$image")" = 101 ]
docker image inspect --format '{{.Size}} octets' "$image"

echo '--- Démarre sans aucun réseau'
docker run -d --name lunea-sans-reseau --network none --read-only --tmpfs /tmp:uid=101 --tmpfs /var/cache/ansm:uid=101 "$image" >/dev/null
sain lunea-sans-reseau

echo "--- Vraie liste d'autorités présente pour joindre l'ANSM"
docker run --rm --entrypoint grep "$image" -c 'BEGIN CERTIFICATE' /etc/ssl/certs/ca-certificates.crt

echo '--- Contrat HTTP, avec les protections de production'
cp "$ici/tests/faux-ansm.mjs" "$LUNEA_ESSAI/"
openssl req -x509 -newkey rsa:2048 -nodes -keyout "$LUNEA_ESSAI/cle.pem" -out "$LUNEA_ESSAI/ca.pem" -days 2 \
  -subj /CN=ansm.sante.fr -addext subjectAltName=DNS:ansm.sante.fr 2>/dev/null
docker run --rm --entrypoint cat "$image" /etc/nginx/nginx.conf > "$LUNEA_ESSAI/nginx.conf"
# Droits lisibles par les utilisateurs non privilégiés des conteneurs ; certificat fictif et jetable.
chmod 755 "$LUNEA_ESSAI"; chmod 644 "$LUNEA_ESSAI"/*
essai up -d
app=$(essai ps -q app)
sain "$app"
node "$ici/tests/verifier-http.mjs" http://127.0.0.1:3000 "$sha" http://127.0.0.1:9000

echo '--- Réponse périmée et réponse démesurée (flux gardés 1 s)'
sed -i.origine 's/proxy_cache_valid 200 1h;/proxy_cache_valid 200 1s;/' "$LUNEA_ESSAI/nginx.conf"
grep -q '200 1s' "$LUNEA_ESSAI/nginx.conf"
chmod 644 "$LUNEA_ESSAI/nginx.conf"
essai up -d --force-recreate app
app=$(essai ps -q app)
sain "$app"
node "$ici/tests/verifier-http.mjs" http://127.0.0.1:3000 "$sha" http://127.0.0.1:9000 court

echo '--- Protections effectives'
[ "$(docker inspect --format '{{.HostConfig.ReadonlyRootfs}} {{.HostConfig.CapDrop}} {{.HostConfig.SecurityOpt}} {{.HostConfig.Memory}}' "$app")" = 'true [ALL] [no-new-privileges:true] 100663296' ]
if docker exec "$app" sh -c ': > /usr/share/nginx/html/essai' 2>/dev/null; then echo 'système de fichiers modifiable'; exit 1; fi
docker stats --no-stream --format 'Mémoire : {{.MemUsage}}' "$app"

echo '--- Configurations nginx de la VM'
for f in production preproduction; do
  # Un nginx non privilégié ne peut pas ouvrir le port 80 ni écrire dans /var/log : seuls ces deux points changent.
  sed 's/127.0.0.1:80;/127.0.0.1:8080;/; s#/var/log/nginx/error.log#/dev/stderr#' "$ici/vm/nginx-$f.conf" > "$LUNEA_ESSAI/$f.conf"
  chmod 644 "$LUNEA_ESSAI/$f.conf"
  printf 'pid /tmp/nginx.pid;\nevents {}\nhttp { include /essai/%s.conf; }\n' "$f" > "$LUNEA_ESSAI/hote-$f.conf"
  chmod 644 "$LUNEA_ESSAI/hote-$f.conf"
  docker run --rm -v "$LUNEA_ESSAI:/essai:ro" --entrypoint nginx "$image" -t -c "/essai/hote-$f.conf"
done
echo 'Image validée.'
