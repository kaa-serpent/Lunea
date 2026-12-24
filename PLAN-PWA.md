# Plan : Lunea en PWA pour Android et iPhone

Document destiné à un agent orchestrateur et à son équipe. Rédigé le 24 décembre 2026.

**Décisions prises le 24 décembre 2026 :** PWA à 0 € plutôt que l'app native à 99 $/an, avec les pertes de la section 3 (G0) ; adresse définitive `https://lunea.accesdiscret.fr` (G1).

**Précisions de l'utilisateur, prioritaires sur la suite du document :**

- **Aucun journal natif à reprendre.** G2 est supprimé, ainsi que les essais et le guide de migration depuis le natif. Le format `.lunea` v1 reste, prouvé par un aller-retour web et les vecteurs de test existants.
- **Notifications Android au mieux, sans jamais gêner l'iPhone** (lot G). Détection de fonction uniquement : Periodic Background Sync dans Chrome pour une PWA installée. Chrome décide de l'heure et de la fréquence : l'interface annonce un rappel approximatif, jamais une heure garantie. Le service worker ne lit que l'échéancier et des textes neutres, jamais le journal. Sans prise en charge : rappels à l'ouverture et `.ics`.
- **Page de présentation avec installation** : c'est l'accueil hors de l'app installée (lot D). Belle, courte, avec étapes propres à l'iPhone et à Android.
- **Plus petite VM possible** (lot E) : prendre le plus petit gabarit qui fait tourner l'image. L'image est construite dans la CI GitHub, pas sur la VM.

## Avancement

État au 24 décembre 2026.

| Lot | État |
| --- | --- |
| A Socle, B Coffre, C Sauvegarde, D PWA hors ligne, E Hébergement, G Rappels, rapport, ANSM | Intégrés dans `pwa` |
| F Coquille et confidentialité, avec les branchements de G | En cours |
| H Recette et documentation, revue indépendante | À faire |
| Préproduction (G3), essais sur téléphones, production (G4) | À faire, accord explicite requis |

## 1. Objectif

Une seule application web installable, à une adresse unique, sans magasin d'applications, sans ordinateur et sans abonnement Apple. Elle remplace les applications natives.

**Réussite :** sur un iPhone et un Android réels, une personne ouvre le lien, installe Lunea sur l'écran d'accueil, saisit une journée, ferme tout, passe en mode avion, retrouve sa saisie, puis exporte et restaure une sauvegarde `.lunea`.

**Invariants du produit** (voir `CLAUDE.md`) : français, gratuit, sans compte ni télémétrie, journal uniquement sur l'appareil, prévisions indicatives, aucun mode partenaire, grossesse ou post-partum. Données fictives uniquement dans les tests.

**Hors périmètre :** synchronisation, notifications push, passkeys, refonte graphique, nouvelles fonctions de santé.

## 2. Ce qui a été vérifié

Essai fait sur une copie jetable, le dépôt n'a pas été modifié.

| Constat | Conséquence |
| --- | --- |
| L'export web réussit avec `react-dom`, `react-native-web` et l'extension `wasm` déclarée dans Metro (501 modules, 3,9 Mo) | On garde Expo et les écrans existants. **Seul l'assemblage est prouvé, pas l'exécution dans un navigateur.** L'extension `wasm` devient inutile une fois `expo-sqlite` retiré. |
| `Alert.alert` de React Native Web est une fonction vide ; environ 25 appels dans 8 fichiers | Sans remplacement, les confirmations et erreurs disparaissent en silence. **Bloquant.** |
| `BackHandler` n'est pas pris en charge sur le web | Le bouton retour passe par l'API History. |
| Le journal est un seul JSON avec un numéro de révision (`src/storage/index.ts`) | IndexedDB suffit, SQLite est superflu. |
| Les flux RSS de l'ANSM répondent sans en-tête `Access-Control-Allow-Origin` | Le navigateur ne pourra pas les lire directement : relais nécessaire. |
| `libsodium-wrappers-sumo` 0.8.4 est déjà une dépendance transitive | Candidat pour relire les sauvegardes v1. Compatibilité à prouver au lot C. |

**À vérifier sur appareil, sans supposer :**

- iOS : WebKit annonce une [exemption de la purge à 7 jours pour les apps de l'écran d'accueil](https://webkit.org/blog/14403/updates-to-storage-policy/), mais des rapports de bugs se contredisent.
- Partage d'un fichier `.lunea` et impression depuis une PWA installée.
- Ouverture d'un fichier `.ics` depuis une PWA installée sur iPhone.

## 3. Ce que l'on perd, à assumer dans l'interface

| Fonction native | Dans la PWA |
| --- | --- |
| Rappels programmés hors ligne | **Pas de solution fiable sans serveur sur iPhone.** Remplacés par des rappels à l'ouverture et un export `.ics` vers le calendrier du téléphone, aux titres neutres. |
| Widget | Supprimé. |
| Blocage des captures d'écran | Impossible. Un écran neutre s'affiche au passage en arrière-plan, sans garantie pour l'aperçu du sélecteur d'apps. |
| Clé protégée par le système | Chiffrement réel au repos **seulement si le verrouillage par phrase est activé**. Sinon, la clé est dans le même navigateur que les données. |
| Verrouillage biométrique | Phrase de verrouillage. Passkey éventuelle plus tard. |
| Données conservées par l'app | Effacer les données du navigateur ou supprimer l'app **peut effacer le journal**. Sauvegardes mises en avant. |

## 4. Décisions d'architecture

Les agents les appliquent. Toute remise en cause passe par l'orchestrateur.

1. **Web uniquement.** Le tag `native-final` conserve le natif. Pas de double implémentation. On retire `plugins/`, `modules/`, `eas.json`, les workflows natifs et les dépendances natives remplacées.
2. **Rendu :** Expo 55, React Native Web et Metro, export statique d'une page unique.
3. **Stockage :** IndexedDB, derrière l'interface `JournalRepository` actuelle.
   - WebCrypto AES-256-GCM, IV aléatoire neuf à chaque écriture, révision et version authentifiées.
   - Une transaction IndexedDB se ferme pendant un `await` WebCrypto. Donc : lire, déchiffrer, modifier, chiffrer, **puis** ouvrir une transaction courte qui compare la révision avant d'écrire.
   - Web Locks sérialise les onglets, BroadcastChannel les avertit. La comparaison de révision reste obligatoire.
   - La génération précédente est gardée pour récupération. Un journal illisible n'est **jamais** remplacé par un journal vide.
   - `erase()` supprime toutes les générations et renouvelle la clé.
4. **Clés :**
   - Sans verrouillage : clé AES non extractible dans IndexedDB.
   - Avec verrouillage : nouvelle clé de données, enveloppée par une clé dérivée de la phrase (Argon2id, mêmes coûts que `.lunea`, 8 caractères minimum). Aucune copie non enveloppée ne subsiste.
   - Activer, désactiver ou changer la phrase rechiffre le journal dans une seule transaction. Une interruption laisse l'ancien ou le nouvel état, jamais un mélange.
   - Phrase oubliée : restauration d'une sauvegarde ou effacement. À afficher **avant** l'activation, avec proposition d'exporter.
5. **Sauvegarde :** format `.lunea` v1 inchangé, `schemaVersion` reste à 1. Argon2id s'exécute dans un Web Worker. L'import n'active jamais rappels ni verrouillage.
6. **ANSM :** relais Nginx sur la même origine, limité aux trois flux de `news.ts`, avec cache et sans paramètre libre. L'ANSM ne voit plus l'adresse IP de la personne.
7. **Hors ligne :** service worker maison qui précharge la coquille et les fichiers versionnés. Mise à jour proposée par un bandeau, **jamais** de rechargement avec un brouillon non enregistré. Aucune donnée du journal dans Cache Storage, les URL ou les journaux.
8. **Installation :**
   - Sur iPhone, Safari et l'app installée peuvent avoir des stockages séparés. La saisie n'est donc proposée **qu'une fois l'app installée** ; avant, un écran explique « Partager → Sur l'écran d'accueil ».
   - Sur Android, utiliser l'invite d'installation si elle existe, sinon des instructions.
   - Appeler `navigator.storage.persist()` et afficher honnêtement le résultat.
9. **Sécurité :** CSP stricte sans script tiers, avec `'wasm-unsafe-eval'` si libsodium l'exige et `style-src 'unsafe-inline'` pour React Native Web ; `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy: no-referrer`.
10. **Origine définitive :** les données sont liées à l'adresse exacte. `https://lunea.accesdiscret.fr`. **En changer oblige chaque personne à exporter puis restaurer son journal.**

### Contrat partagé, figé au lot A

```ts
// src/contracts/platform.ts — la forme peut être affinée au lot A, puis elle est gelée.
export type VaultState = 'empty' | 'open' | 'locked' | 'unreadable';
export interface Vault {
  state(): Promise<VaultState>;
  open(): Promise<JournalRepository>;              // refuse si verrouillé ou illisible
  unlock(phrase: string): Promise<JournalRepository>;
  lock(): void;
  enableLock(phrase: string): Promise<void>;
  disableLock(phrase: string): Promise<void>;
  eraseForgotten(): Promise<void>;                 // après double confirmation dans l'interface
  onExternalChange(listener: () => void): () => void;
  // Ajoutés après le lot A : changePhrase, canRecover, recoverPrevious. Voir le fichier, qui fait référence.
}
export interface DialogButton { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }
export type ShowDialog = (title: string, message?: string, buttons?: DialogButton[]) => void;
export interface Files {
  pick(accept: string, maxBytes: number): Promise<{ name: string; text: string } | null>;
  save(name: string, mime: string, content: string): Promise<'shared' | 'downloaded' | 'cancelled'>;
}
```

`PortableSettings` garde tous ses champs, y compris `widgetEnabled`, pour relire les anciennes sauvegardes. L'état réel du verrou vient de `Vault`, pas de `lockEnabled`.

## 5. Équipe et lots

Un agent par lot, dans son worktree. **Un fichier n'a qu'un propriétaire par vague.** Une modification hors périmètre est demandée à l'orchestrateur. Huit lots, quatre agents au plus en parallèle.

```text
Vague 1 :  A Socle
Vague 2 :  B Coffre │ C Fichiers et sauvegarde │ D PWA hors ligne │ E Hébergement
Vague 3 :  F Coquille et confidentialité │ G Rappels, rapport, ANSM
Vague 4 :  H Recette et documentation, puis revue indépendante
```

### A. Socle web

- **Fichiers :** `package.json`, lockfile, `app.config.ts`, `metro.config.js`, `index.ts`, `src/contracts/platform.ts`, `src/platform/dialog.tsx`, `playwright.config.ts`, `.github/workflows/check.yml` ; suppressions natives. **Seul lot autorisé à changer les dépendances.**
- **Travail :** tag `native-final`, branche `pwa` ; dépendances web, `libsodium-wrappers-sumo` et Playwright ; contrat gelé ; `showDialog` accessible (focus piégé, Échap, retour du focus) ; remplacement de tous les `Alert.alert` ; ébauches typées des modules des autres lots, qui lèvent une erreur explicite, pour que chaque lot compile.
- **Acceptation :** `npm run check` et l'export web passent ; l'écran d'accueil s'affiche dans Chromium et WebKit ; plus aucun `Alert.alert` ni import natif retiré.

### B. Coffre et stockage

- **Fichiers :** `src/storage/**`.
- **Travail :** `Vault` et `JournalRepository` selon les décisions 3 et 4. Réutiliser `validation.ts` et `merge.ts` sans changer leurs règles.
- **Acceptation :** tests dans de vrais navigateurs, pas seulement avec une fausse base. Persistance après relance, deux onglets concurrents sans perte, quota dépassé, interruption pendant un rechiffrement, contenu altéré refusé et conservé, mauvaise phrase, aperçu d'import périmé rejeté. Avec verrou, ni texte clair ni clé utilisable dans IndexedDB.

### C. Fichiers et sauvegarde

- **Fichiers :** `src/backup/**`, `src/platform/files.ts`, `src/features/backup/**`.
- **Travail :** codec dans un worker, sélection avec contrôle de taille avant lecture, partage si `canShare` l'accepte, sinon téléchargement. Imports CSV, Clue et Flo conservés. Date de dernière sauvegarde et rappel discret dans l'app.
- **Acceptation :** aller-retour web ; mauvaise phrase, fichier tronqué ou trop gros refusés ; interface fluide pendant Argon2id.

### D. PWA et hors ligne

- **Fichiers :** `public/**` (page, manifeste, icônes), `src/pwa/**`, `scripts/build-pwa.mjs`.
- **Travail :** manifeste français, icônes dont maskable et Apple, zones sûres ; service worker versionné ; bandeau de mise à jour ; écran d'installation ; persistance. Réduire le logo (748 Ko).
- **Acceptation :** rechargement hors ligne complet, polices et worker compris ; passage d'une version N à N+1 avec brouillon ouvert sans perte ; première visite interrompue récupérable ; Cache Storage sans donnée du journal.

### E. Hébergement Mustelinet

- **Fichiers :** `Dockerfile`, `.dockerignore`, `compose.yaml`, `deploy/**`, `.github/workflows/image.yml`.
- **Entrée :** guide local `/Users/guillaume.decadoudal/Documents/perso/BioCold/DEPLOIEMENT-MUSTELINET.md`. **Ne pas le copier dans ce dépôt, qui est public.** Ne toucher à aucune ressource d'une autre application.
- **Adaptations du guide :**
  - code à la racine, pas dans `app/` ; commandes Mac au lieu de PowerShell ;
  - image finale Nginx non privilégiée servant des fichiers statiques sur `127.0.0.1:3000`, sans Node, base, volume ni `/etc/lunea.env` ;
  - dépôt public : clone HTTPS possible sans clé de déploiement GitHub ;
  - préproduction sur un **sous-domaine distinct** et le port 3001, avec sa propre route de tunnel.
- **Travail :** `/api/health` avec SHA ; relais ANSM à cache ; en-têtes de sécurité ; `index.html`, manifeste et service worker en `no-cache`, fichiers hachés immuables ; journaux d'accès désactivés dans les deux Nginx ; scripts `--check`, `--deploy` et `--rollback` selon les sections 12 et 13 du guide.
- **Cloudflare :** désactiver sur ce domaine toute injection de script (Web Analytics, Rocket Loader) et tout défi anti-robot. Pas de Cloudflare Access sur l'app publique ; le garder sur SSH.
- **Acceptation :** conteneur `healthy`, en-têtes testés, chemins ANSM non prévus refusés, retour arrière testé localement. **Aucun déploiement dans ce lot.**

### F. Coquille, confidentialité, compatibilité

- **Fichiers :** `App.tsx`, `src/ui.tsx`, `src/features/privacy/**`, `src/features/journal/**`, `src/features/calendar/**`, `src/features/insights/**` ; suppression de `src/features/widget/**`.
- **Travail :** démarrage selon `VaultState` ; écran de verrouillage avant tout affichage ; écran neutre sur `visibilitychange` ; délai de reverrouillage (immédiat, 1 min, 5 min), brouillon conservé ; retour via History ; intégration de D ; claviers, zones sûres, focus et `aria-hidden` des écrans masqués.
- **Acceptation :** tous les écrans parcourus en 360 et 390 px dans les quatre thèmes ; bouton retour cohérent, brouillon protégé ; navigation au clavier ; aucun contenu du journal avant déverrouillage, même un instant.

### G. Rappels, rapport, ANSM

- **Fichiers :** `src/features/reminders/**`, `src/features/report/**`, `src/features/contraception/**`.
- **Travail :** rappels échus affichés à l'ouverture à partir de `plan.ts` ; export `.ics` neutre, avec heures locales, récurrences et identifiants stables ; textes qui n'annoncent plus de notification ; rapport par impression du navigateur depuis `reportHtml.ts` ; ANSM par le relais, cache distinct du journal.
- **Acceptation :** `.ics` testé avec changement d'heure et réimport sans doublon ; aucun terme de santé dans le fichier ; rapport échappé et paginé ; panne ANSM sans effet sur le reste.

### H. Recette et documentation

- **Fichiers :** `e2e/**`, `README.md`, `CLAUDE.md`, `VALIDATION.md`, `docs/**`.
- **Travail :** parcours complets Playwright (Chromium et WebKit), page de confidentialité, guide d'installation iPhone et Android, promesses corrigées partout. Expliquer que l'hébergeur et Cloudflare voient l'adresse IP et livrent le code, mais ne reçoivent pas le journal.
- **Acceptation :** les tests passent sur l'image Docker exacte à déployer ; aucune promesse native restante.

**Revue indépendante :** un agent neuf, sans les conclusions des auteurs, relit B, C, D et les en-têtes de E en cherchant la perte de données, l'exposition du journal et les mises à jour cassées. Les problèmes graves retournent au lot concerné.

## 6. Points d'arrêt : décision humaine

| Point | Quand | Décision |
| --- | --- | --- |
| **G0** ✅ | Avant la vague 1 | Validé : pertes de la section 3 acceptées |
| **G1** ✅ | Avant le lot E | Validé : `lunea.accesdiscret.fr`. Préproduction : `test-lunea.accesdiscret.fr`, SSH : `ssh-lunea.accesdiscret.fr` (noms proposés, à confirmer à G3) |
| **G3** | Fin de vague 3 | Autoriser la création de la VM, du tunnel et des sous-domaines, puis la préproduction |
| **G4** | Après recette sur appareils | Autoriser la production, en citant VM, domaine et SHA. Une fusion ou un push ne vaut pas accord |

G3 peut être avancé : B, C, D et G gagnent à être essayés tôt sur un vrai iPhone, en HTTPS.

## 7. Recette sur appareils réels

Playwright WebKit **ne remplace pas** un iPhone. Consigner modèle, version, date et résultat dans `VALIDATION.md`. Un essai non fait est noté « non vérifié ».

| Essai | iPhone | Android |
| --- | --- | --- |
| Installer depuis le lien, sans ordinateur | ☐ | ☐ |
| Saisir, fermer, redémarrer, retrouver la saisie | ☐ | ☐ |
| Tout utiliser en mode avion | ☐ | ☐ |
| Exporter, effacer, restaurer une sauvegarde | ☐ | ☐ |
| Verrouiller, déverrouiller, mauvaise phrase | ☐ | ☐ |
| Mettre à jour N → N+1 avec un brouillon | ☐ | ☐ |
| Ajouter les rappels `.ics` au calendrier | ☐ | ☐ |
| Imprimer ou enregistrer le rapport en PDF | ☐ | ☐ |
| VoiceOver ou TalkBack, grands textes | ☐ | ☐ |
| Données présentes après plus de 7 jours sans ouverture | ☐ | ☐ |

Le dernier essai prend plus d'une semaine. Jusqu'à son résultat, présenter la version comme une bêta et recommander des sauvegardes régulières.

## 8. Règles de l'orchestrateur

1. Lire ce plan, `CLAUDE.md`, `docs/reprise.md` et `src/backup/README.md`. G0 et G1 sont validés.
2. Partir de `origin/main` à jour, puis reprendre le commit « Faire revenir le bouton retour Android à l'écran précédent » de `feat/distribution` (seule sa logique `backTarget` est utile).
3. Lancer les lots dans l'ordre des vagues. Ne pas lancer une vague tant que la précédente n'est pas intégrée et verte.
4. Relire chaque diff, refuser les fichiers hors périmètre et **relancer soi-même** les contrôles. Un compte rendu d'agent n'est pas une preuve.
5. Après chaque fusion : `npm run check`, `npm run test:core`, export web, Playwright.
6. Après deux échecs d'un lot sur le même point, s'arrêter et exposer le problème.
7. Ne jamais déployer, créer de ressource, publier de Release ni supprimer de données sans accord explicite. Ne jamais afficher de secret.
8. À chaque fin de vague, résumer : fait, prouvé, non vérifié, décision attendue.

### Consigne type pour un sous-agent

```text
Tu réalises le lot <X> de PLAN-PWA.md, dans ton worktree, sur la branche pwa-<x>.
Lis d'abord CLAUDE.md, les sections 1 à 4 du plan et ton lot.
Ne modifie que les fichiers de ton lot. Les contrats de src/contracts sont gelés :
si tu dois en changer un ou ajouter une dépendance, arrête-toi et explique pourquoi.
Textes et commits en français, données fictives uniquement, aucun déploiement.
Prouve chaque critère d'acceptation par un test ou une commande.
Rends : fichiers changés, commandes et résultats réels, critères non prouvés, risques.
```

### Consigne de lancement

```text
Tu es l'orchestrateur du passage de Lunea en PWA. Lis PLAN-PWA.md en entier et applique-le.
G0 et G1 sont validés : adresse définitive https://lunea.accesdiscret.fr.
Commence par le lot A, puis délègue chaque lot à un sous-agent dans un worktree isolé.
Arrête-toi à chaque point d'arrêt et demande-moi la décision.
```

## 9. Après la mise en production

- **Mises à jour :** déployer le SHA approuvé. Les personnes reçoivent la nouvelle version à l'ouverture suivante, via le bandeau.
- **Retour arrière :** le code peut revenir en arrière, pas les données. Toute évolution du stockage doit rester lisible par la version précédente, ou être précédée d'une sauvegarde proposée.
- **Clé Android et Release en brouillon :** les conserver jusqu'à la production, puis demander à l'utilisateur avant de les supprimer.
