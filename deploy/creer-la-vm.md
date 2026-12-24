# Créer la VM de Lunea et installer la préproduction

Consigne pour un agent qui a déjà accès à OpenStack (Mustelinet) et à Cloudflare dans le navigateur. Elle suffit pour ce travail ; [README.md](README.md) donne les explications et le dépannage.

**But :** une petite VM dédiée, jointe seulement par un tunnel Cloudflare, avec Lunea sur `https://test-lunea.accesdiscret.fr`.
**Hors périmètre :** la production (`lunea.accesdiscret.fr`), qui demande un accord séparé après les essais sur téléphone.

## Règles

1. **Commencer par regarder sans rien modifier.** Si un nom ci-dessous existe déjà, s'arrêter et demander.
2. **Ne modifier, réutiliser ni supprimer aucune ressource d'une autre application** : VM, IP, clé, groupe, tunnel, DNS, règle ou réglage général de la zone. D'autres applications sont sur le même compte.
3. **Attendre l'accord de la personne** aux deux arrêts marqués ⛔.
4. **Ne jamais lire, afficher, recopier ou photographier** le jeton du tunnel, la clé privée SSH, sa phrase ou `~/Lunea-amorcage/cloud-init.yaml`. Les étapes marquées 👤 sont faites par la personne.
5. Ne pas contourner une erreur en ouvrant un port, en ajoutant une IP publique ou en désactivant une vérification. S'arrêter et montrer l'erreur.
6. Ne rien commiter ni pousser. Ne pas modifier le code.

## Valeurs exactes

| Où | Ressource | Valeur |
| --- | --- | --- |
| OpenStack | Projet, région, réseau | Donnés par la personne ou son guide Mustelinet local |
| OpenStack | Paire de clés | `lunea-deploy` |
| OpenStack | Groupe de sécurité | `lunea-tunnel`, **aucune règle d'entrée** |
| OpenStack | VM | `lunea-prod`, Ubuntu 24.04 LTS (amd64) |
| OpenStack | Taille | **Le plus petit gabarit avec au moins 1 vCPU, 1 Go de mémoire et 10 Go de disque** |
| Cloudflare | Tunnel | `lunea-prod`, type `cloudflared`, géré depuis le tableau de bord |
| Cloudflare | Noms | `lunea`, `test-lunea` et `ssh-lunea` sous `accesdiscret.fr` |
| Cloudflare | Access | Application `ssh-lunea` seulement |

Version à installer, vérifiée par la CI le 24 décembre 2026 :

```text
SHA        18dd0ead35cc30056eb6806b5cefcffe8de2dcd3
Empreinte  sha256:4fdb66bb1d6db58d6523e405580fe646908973fb3d289b1572e39acf7ac544fa
```

## 1. Relever l'existant (lecture seule)

- **OpenStack :** quotas restants, gabarits et prix s'il est affiché, image Ubuntu 24.04, réseau qui donne accès à Internet, noms déjà pris.
- **Cloudflare :** absence de tunnel `lunea-prod` et d'enregistrements DNS `lunea`, `test-lunea`, `ssh-lunea`. Relever, sans les changer, l'état de *Always Use HTTPS*, *Bot Fight Mode* et *Web Analytics*.

> ⛔ **Arrêt 1.** Présenter le gabarit choisi, son prix ou « non affiché », le réseau, la nécessité ou non d'une IP flottante et la liste des ressources à créer. Attendre l'accord.

## 2. 👤 Clé SSH

Dans un terminal du Mac. Choisir une phrase secrète et la garder pour soi.

```bash
test -e ~/.ssh/lunea-deploy || ssh-keygen -t ed25519 -f ~/.ssh/lunea-deploy -C lunea-deploy
ssh-add --apple-use-keychain ~/.ssh/lunea-deploy
```

L'agent importe ensuite dans OpenStack **le contenu de `~/.ssh/lunea-deploy.pub` uniquement**, sous le nom `lunea-deploy`, type SSH.

## 3. Cloudflare

1. Créer le tunnel `lunea-prod`. Il reste hors ligne jusqu'au démarrage de la VM.
2. 👤 **Dès que la commande d'installation est affichée**, cliquer sur son bouton de copie, **sans l'exécuter**, puis lancer depuis le dépôt :

   ```bash
   bash deploy/vm/preparer-amorcage.sh
   ```

   Le script prend le jeton dans le presse-papiers et prépare `~/Lunea-amorcage/cloud-init.yaml`.
3. **Avant toute route**, créer l'application Access *self-hosted* pour `ssh-lunea.accesdiscret.fr`, avec une seule règle *Allow* limitée à l'adresse e-mail que la personne indique. Ni « Everyone », ni domaine entier.
4. Ajouter les routes du tunnel. Écrire `127.0.0.1`, pas `localhost` :

   | Nom | Type | Destination |
   | --- | --- | --- |
   | `ssh-lunea.accesdiscret.fr` | SSH | `127.0.0.1:22` |
   | `test-lunea.accesdiscret.fr` | HTTP | `127.0.0.1:80` |
   | `lunea.accesdiscret.fr` | HTTP | `127.0.0.1:80` |

   `lunea` ne servira rien tant que la production n'est pas installée. **Pas d'Access sur `lunea` ni `test-lunea`** : cela casserait l'installation de l'app.
5. Ajouter des règles limitées à ces deux noms, avec ce filtre :

   ```text
   (http.host in {"lunea.accesdiscret.fr" "test-lunea.accesdiscret.fr"})
   ```

   - **Configuration :** désactiver Rocket Loader, Email Obfuscation, Browser Integrity Check, Web Analytics (RUM) et Zaraz s'ils sont proposés ; niveau de sécurité le plus bas.
   - **Cache :** *Browser TTL* → respecter les en-têtes d'origine.
   - **Redirection :** `http://` vers `https://`, seulement si *Always Use HTTPS* est inactif.

   Si *Bot Fight Mode* ou *Web Analytics* automatique est actif pour toute la zone, **ne pas le changer** : le signaler.

## 4. OpenStack

1. Groupe `lunea-tunnel` : aucune entrée. En sortie : UDP et TCP 53, UDP 123, TCP 80 et 443, UDP et TCP 7844. Supprimer la sortie « tout autorisé » ajoutée par défaut **dans ce nouveau groupe seulement**.
2. Préparer l'instance `lunea-prod` : image, gabarit et réseau validés, paire `lunea-deploy`, groupe `lunea-tunnel` **seul** (retirer `default`).
3. 👤 Dans *Configuration* ou *Customization Script*, charger soi-même `~/Lunea-amorcage/cloud-init.yaml`. Son contenu s'affiche à l'écran : l'agent ne doit pas regarder cette page. Passer ensuite à une autre étape de l'assistant.

> ⛔ **Arrêt 2.** Rappeler nom, image, gabarit, disque, réseau, groupe et prix. Attendre l'accord avant de lancer.

4. Lancer la VM. Attendre `LUNEA_AMORCAGE_PRET` dans la console, puis un tunnel « Healthy » dans Cloudflare. Noter les empreintes SSH affichées dans la console (`SSH HOST KEY FINGERPRINTS`).
5. Si rien n'apparaît après 15 minutes, montrer la fin de la console et s'arrêter. Ne pas recréer la VM sans accord.

## 5. Connexion

Ajouter à `~/.ssh/config`, sans toucher au reste :

```sshconfig
Host lunea-prod
    HostName ssh-lunea.accesdiscret.fr
    User ubuntu
    IdentityFile ~/.ssh/lunea-deploy
    IdentitiesOnly yes
    ProxyCommand /opt/homebrew/bin/cloudflared access ssh --hostname %h
```

👤 À la première connexion, s'identifier dans la page Cloudflare. **Comparer l'empreinte proposée à celle de la console OpenStack** avant de répondre `yes`.

```bash
ssh lunea-prod 'cloud-init status --wait; systemctl is-active ssh nginx docker cloudflared; swapon --show; free -m; df -h /'
```

Attendu : `status: done`, quatre fois `active`, un fichier d'échange de 1 Go et plus de 1 Go libre sur le disque.

## 6. Installer la préproduction

```bash
ssh lunea-prod 'sudo git -C /opt/lunea pull --ff-only && sudo bash /opt/lunea/deploy/deployer.sh --check'
ssh lunea-prod 'sudo bash /opt/lunea/deploy/deployer.sh --deploy 18dd0ead35cc30056eb6806b5cefcffe8de2dcd3 --empreinte sha256:4fdb66bb1d6db58d6523e405580fe646908973fb3d289b1572e39acf7ac544fa'
```

**Ne pas ajouter `--production`.** Le script vérifie la santé et retire la version si elle échoue.

## 7. Vérifier depuis le Mac

```bash
curl -s  https://test-lunea.accesdiscret.fr/api/health                          # status ok et le SHA ci-dessus
curl -sI https://test-lunea.accesdiscret.fr/app/ | grep -i content-security     # une politique est présente
curl -sI https://test-lunea.accesdiscret.fr/sw.js | grep -i '^cache-control'    # no-cache
curl -s  https://test-lunea.accesdiscret.fr/ | grep -ciE 'cloudflareinsights|rocket-loader|cdn-cgi'   # 0
curl -sI http://test-lunea.accesdiscret.fr/ | head -1                           # 301 ou 308
curl -s -o /dev/null -w '%{http_code}\n' https://test-lunea.accesdiscret.fr/api/ansm/actualites       # 200
```

Ouvrir aussi l'adresse dans le navigateur : la page de présentation puis `/app/` doivent s'afficher sans erreur dans la console.

## 8. 👤 Renouveler le jeton

Le premier jeton reste dans les métadonnées OpenStack. Une fois tout vérifié :

1. Dans Cloudflare, renouveler le jeton du tunnel `lunea-prod`, puis copier le nouveau.
2. Dans son propre terminal, remplacer le contenu du fichier et enregistrer :

   ```bash
   ssh -t lunea-prod 'sudoedit /etc/cloudflared/tunnel-token'
   ssh lunea-prod 'sudo systemctl restart cloudflared'
   ```

   Le redémarrage coupe la connexion quelques secondes. Garder une autre session SSH ouverte ne suffit pas : elle passe par le même tunnel. Vérifier le fichier avant de redémarrer.
3. Vérifier que le tunnel redevient « Healthy » et que `ssh lunea-prod true` fonctionne.
4. Supprimer la copie : `rm -r ~/Lunea-amorcage`.

## 9. Compte rendu attendu

- Ressources créées, avec leur nom, le gabarit et le prix s'il est connu.
- Résultat réel de chaque commande des étapes 5 à 7.
- Réglages généraux Cloudflare relevés mais non modifiés.
- Ce qui a échoué, a été sauté ou reste à faire.
- Aucun secret.

**En cas d'abandon**, ne rien supprimer sans accord. Lister ce qui a été créé.
