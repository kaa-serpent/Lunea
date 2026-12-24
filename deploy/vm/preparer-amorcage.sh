#!/usr/bin/env bash
# À lancer par la personne, sur le Mac, après avoir copié la commande d'installation du tunnel dans Cloudflare.
# Écrit la copie confidentielle de cloud-init hors du dépôt, sans jamais afficher le jeton, puis vide le presse-papiers.
set -euo pipefail
umask 077
modele=$(cd "$(dirname "$0")" && pwd)/cloud-init.yaml.example
sortie=${1:-$HOME/Lunea-amorcage/cloud-init.yaml}
[ ! -e "$sortie" ] || { echo "Le fichier existe déjà : $sortie. Le supprimer d'abord s'il ne sert plus." >&2; exit 1; }
mkdir -p "$(dirname "$sortie")"
pbpaste | python3 -c '
import base64, json, os, re, sys
modele, sortie = sys.argv[1:]
MARQUE = "      REMPLACER_PAR_LE_JETON_DU_TUNNEL\n"
def valable(texte):
    try: contenu = json.loads(base64.b64decode(texte + "=" * (-len(texte) % 4)))
    except ValueError: return False
    return isinstance(contenu, dict) and {"a", "t", "s"} <= contenu.keys()
jetons = {t for t in re.findall(r"eyJ[A-Za-z0-9+/_=-]{40,}", sys.stdin.read()) if valable(t)}
if len(jetons) != 1: sys.exit("Aucun jeton de tunnel reconnu dans le presse-papiers. Copier la commande dans Cloudflare, puis recommencer.")
texte = open(modele, encoding="utf-8").read()
if texte.count(MARQUE) != 1: sys.exit("Modèle cloud-init inattendu.")
with os.fdopen(os.open(sortie, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as fichier:
    fichier.write(texte.replace(MARQUE, "      " + jetons.pop() + "\n"))
' "$modele" "$sortie"
printf '' | pbcopy
echo "Prêt : $sortie (confidentiel, à supprimer après la création de la VM)."
