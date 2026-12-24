# Héberger Lunea

La VM ne compile rien : GitHub Actions teste l'image, la publie, et la VM la télécharge par empreinte. Le serveur livre des fichiers et relaie trois flux publics de l'ANSM. **Il ne reçoit jamais le journal**, n'a ni base, ni volume, ni secret applicatif. Seul secret de la VM : le jeton du tunnel.

```text
Application :    navigateur → Cloudflare (HTTPS) → tunnel → nginx de la VM → conteneur 127.0.0.1:3000
Préproduction :  même chemin, test-lunea → conteneur 127.0.0.1:3001
Administration : Mac + cloudflared → ssh-lunea (Cloudflare Access) → tunnel → SSH de la VM
```

Cloudflare voit l'adresse IP des visiteurs, comme tout intermédiaire. Les deux nginx n'écrivent aucun journal d'accès, et l'adresse n'est pas transmise au conteneur.

**Première installation :** suivre [creer-la-vm.md](creer-la-vm.md), une consigne pas à pas qui peut être confiée à un agent.

## Ressources à créer

Toutes sont dédiées à Lunea. Si un nom existe déjà, s'arrêter et chercher à qui il appartient. Ne modifier aucune ressource d'une autre application.

| Où | Ressource | Valeur |
| --- | --- | --- |
| Mac | Clé SSH | `~/.ssh/lunea-deploy` |
| OpenStack | Paire de clés | `lunea-deploy` (clé **publique** seulement) |
| OpenStack | Groupe de sécurité | `lunea-tunnel`, **aucune entrée** |
| OpenStack | VM | `lunea-prod`, Ubuntu 24.04, 1 vCPU, 1 Go de RAM, disque de 10 Go |
| Cloudflare | Tunnel `cloudflared` | `lunea-prod` |
| Cloudflare | Sous-domaines | `lunea`, `test-lunea` et `ssh-lunea` `.accesdiscret.fr` |
| Cloudflare | Application Access | `ssh-lunea.accesdiscret.fr` uniquement |
| GitHub | Paquet | `ghcr.io/kaa-serpent/lunea`, créé par la CI, déjà public |

**Gabarit.** 1 Go est le minimum conseillé : le système, Docker et `cloudflared` occupent l'essentiel de la mémoire, chaque conteneur est limité à 96 Mo. 512 Mo peut suffire avec le fichier d'échange du modèle, mais ce n'est pas mesuré ; dans ce cas, essayer d'abord sans laisser la préproduction allumée. Le disque doit garder au moins 1 Go libre.

**À saisir soi-même, sans jamais les coller dans une conversation ou dans Git :** la phrase de la clé SSH, le jeton du tunnel, l'adresse e-mail autorisée dans Access, et les connexions à OpenStack, Cloudflare et GitHub.

## 1. Sur le Mac

```bash
brew install cloudflared
test -e ~/.ssh/lunea-deploy || ssh-keygen -t ed25519 -f ~/.ssh/lunea-deploy -C lunea-deploy
ssh-add --apple-use-keychain ~/.ssh/lunea-deploy
pbcopy < ~/.ssh/lunea-deploy.pub      # clé publique, à importer dans OpenStack
```

Ajouter dans `~/.ssh/config`. Sur un Mac Intel, `cloudflared` est dans `/usr/local/bin`.

```sshconfig
Host lunea-prod
    HostName ssh-lunea.accesdiscret.fr
    User ubuntu
    IdentityFile ~/.ssh/lunea-deploy
    IdentitiesOnly yes
    ProxyCommand /opt/homebrew/bin/cloudflared access ssh --hostname %h
```

## 2. Publier l'image

1. Pousser sur `pwa` ou `main`. Le workflow **Image Lunea** construit, teste, puis publie l'image. Son résumé donne le SHA et l'empreinte.
2. Le paquet `lunea` est public : la VM n'a besoin d'aucun jeton GitHub.
3. Vérifier que **toute** la CI est verte pour ce SHA, y compris « Verification Lunea » :

```bash
gh run list --repo kaa-serpent/Lunea --commit <SHA>
```

## 3. Cloudflare

Créer le tunnel `lunea-prod`, géré depuis le tableau de bord, et noter son jeton dans un gestionnaire de mots de passe. Ajouter ses routes :

| Nom | Type | Destination |
| --- | --- | --- |
| `lunea.accesdiscret.fr` | HTTP | `127.0.0.1:80` |
| `test-lunea.accesdiscret.fr` | HTTP | `127.0.0.1:80` |
| `ssh-lunea.accesdiscret.fr` | SSH | `127.0.0.1:22` |

Écrire `127.0.0.1` et non `localhost`, qui peut désigner l'IPv6. Créer ensuite l'application Access pour `ssh-lunea.accesdiscret.fr`, avec une règle *Allow* limitée à sa propre adresse e-mail. **Pas d'Access sur `lunea` ni `test-lunea`** : une page de connexion casserait l'installation et le mode hors ligne.

### Réglages limités à Lunea

Les réglages généraux de la zone toucheraient les autres applications du domaine. Utiliser des **règles** avec ce filtre :

```text
(http.host in {"lunea.accesdiscret.fr" "test-lunea.accesdiscret.fr"})
```

| Règle | Réglage |
| --- | --- |
| Configuration | **Désactiver** Rocket Loader, Email Obfuscation, Browser Integrity Check, Web Analytics (RUM), Zaraz et toute réécriture du HTML ; niveau de sécurité au plus bas proposé |
| Cache | *Browser TTL* : **respecter les en-têtes d'origine**. Sinon Cloudflare peut imposer plusieurs heures à `sw.js` et retarder les mises à jour |
| Redirection | `http://` vers `https://`, si *Always Use HTTPS* n'est pas déjà actif |

Deux points n'existent que pour toute la zone. S'ils sont actifs, décider en pensant aux autres applications :

- **Bot Fight Mode** peut défier un visiteur et injecter du script. L'offre gratuite ne permet pas de l'écarter pour un seul sous-domaine.
- **Web Analytics automatique** : exclure les deux noms, ou le désactiver.

En secours, la CSP bloque les scripts étrangers et `no-transform` demande à Cloudflare de ne pas réécrire les pages.

## 4. Créer la VM

1. Copier `vm/cloud-init.yaml.example` **hors du dépôt** et y remplacer `REMPLACER_PAR_LE_JETON_DU_TUNNEL`. Cette copie est confidentielle.
2. Groupe `lunea-tunnel` : aucune entrée. En sortie : DNS, TCP 80 et 443, TCP et UDP 7844.
3. Créer la VM avec la paire `lunea-deploy`, le groupe `lunea-tunnel` et la copie remplie comme données de personnalisation, **avant** le premier démarrage. Aucune IP publique n'est requise si le réseau a déjà accès à Internet.
4. Attendre `LUNEA_AMORCAGE_PRET` dans la console, puis un tunnel « Healthy » dans Cloudflare.
5. Se connecter. À la première fois, comparer l'empreinte affichée à celle de la console OpenStack.

```bash
ssh lunea-prod 'cloud-init status --wait; systemctl is-active ssh nginx docker cloudflared; swapon --show; free -m'
```

6. Le jeton reste dans les métadonnées OpenStack. Le **renouveler** dans Cloudflare, puis le remplacer sur la VM sans qu'il apparaisse dans l'historique. Relire le fichier avant de redémarrer : SSH passe par ce même tunnel, une erreur couperait l'accès.

```bash
ssh lunea-prod
sudoedit /etc/cloudflared/tunnel-token
sudo systemctl restart cloudflared
```

Supprimer enfin la copie remplie du Mac.

## 5. Déployer

Tout se fait en préproduction, sauf avec `--production`. **La production exige un accord explicite citant la VM, le domaine et le SHA.** La préproduction accepte `pwa` et `main`, la production seulement `main`.

```bash
ssh lunea-prod
sudo git -C /opt/lunea pull --ff-only     # met à jour le script, pas l'application
sudo bash /opt/lunea/deploy/deployer.sh --check
sudo bash /opt/lunea/deploy/deployer.sh --deploy <SHA> --empreinte <sha256:…>
```

Après la recette sur iPhone et Android, et l'accord :

```bash
sudo bash /opt/lunea/deploy/deployer.sh --deploy <SHA> --empreinte <sha256:…> --production
```

Le script refuse un SHA inconnu, étranger à la branche ou plus ancien que la production, ainsi qu'une image d'un autre SHA. Il attend un conteneur `healthy`, puis exige le bon SHA sur le conteneur, sur nginx et sur l'adresse publique. **Au moindre échec, il remet la version précédente et la vérifie.** L'application est coupée quelques secondes pendant la bascule ; une app déjà installée continue hors ligne.

Les deux environnements partagent la VM mais ni leurs fichiers, ni leur unité systemd (`lunea-production.service`, `lunea-preproduction.service`). Le script refuse une configuration qui viserait l'autre environnement.

Le code de sortie est 0 seulement si la version demandée est en service.

Pour contrôler depuis le Mac :

```bash
curl -si https://lunea.accesdiscret.fr/api/health     # 200 et le SHA attendu
curl -s https://lunea.accesdiscret.fr/ | grep -ci cloudflare     # 0 : rien d'injecté
curl -sI https://lunea.accesdiscret.fr/sw.js | grep -i cache     # no-cache
```

## Revenir en arrière

```bash
sudo bash /opt/lunea/deploy/deployer.sh --rollback --production
```

L'image et sa configuration précédentes sont conservées. **Les journaux des personnes ne reviennent pas en arrière** : ils sont sur leurs téléphones. Une version qui change le stockage doit donc rester lisible par la précédente.

## Dépanner

| Symptôme | Vérifier |
| --- | --- |
| Erreur Cloudflare 1033 | `sudo systemctl status cloudflared`, sortie réseau 7844 |
| Erreur 502 | `sudo nginx -t`, `sudo docker ps`, version installée ou non |
| « image absente » | CI verte pour ce SHA, paquet public |
| Relais ANSM en 503 | ANSM ou DNS en panne ; le reste de l'application n'est pas touché |
| Mémoire pleine | `free -m`, `sudo docker stats --no-stream` |

```bash
sudo journalctl -u lunea-production -u cloudflared -n 60 --no-pager
sudo docker compose -p lunea-production logs --tail 60
```

Ne pas lancer `docker system prune` : il effacerait l'image de secours.

## Essayer sur un poste avec Docker

```bash
export LUNEA_SHA=$(git rev-parse HEAD)
docker compose up --build -d              # http://127.0.0.1:3000
docker compose down
deploy/tests/image.test.sh lunea:local "$LUNEA_SHA"
bash deploy/tests/deployer.test.sh        # sans Docker, système simulé
```

Les empreintes des images de base sont dans le `Dockerfile`. Les actualiser régulièrement : c'est ainsi qu'arrivent les correctifs de sécurité de nginx et les autorités de certification utilisées pour joindre l'ANSM.
