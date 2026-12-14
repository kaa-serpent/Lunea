# Lunea

Application de suivi menstruel en français pour Android et iPhone, conçue pour fonctionner sans compte, sans serveur applicatif et hors ligne après installation.

Le code contient le journal par date, le calendrier, les champs personnalisés, les comparaisons de cycles, les prévisions avec pause, les rappels locaux, le verrouillage biométrique, les sauvegardes chiffrées `.lunea` avec aperçu de restauration et le rapport PDF par période. Les profils de santé couvrent notamment la température basale, les tests LH, l’impact des douleurs et les habitudes quotidiennes.

Dans Tendances, le sélecteur Cycles / Règles permet de comparer les durées sur 90 jours, 180 jours ou tout l’historique. La durée des règles exclut le spotting et les cycles au flux incomplet. Les graphiques de ressenti couvrent les cinq symptômes. La fréquence par phase utilise uniquement les jours renseignés des cycles terminés exploitables. Ces repères calendaires sont théoriques et disparaissent quand les prévisions sont en pause. Les calculs restent sur l’appareil.

## État de cette livraison

Consulter le [guide de reprise](docs/reprise.md) pour les fonctions gratuites, les points à valider et les prochaines étapes. Les résultats historiques de VALIDATION.md concernent les versions précédentes.

Les dépendances sont installées et le `package-lock.json` est présent. TypeScript et les tests Vitest réussissent. Sur le Galaxy S21, la migration automatique, l’ouverture du journal, l’enregistrement après relance, les sauvegardes chiffrées avec restauration et le PDF ont été essayés avec succès dans le client de développement. Les états des écrans sont conservés au retour des sélecteurs de fichiers. La compilation de l’APK autonome reste bloquée par un refus d’accès Java au cache Windows ; aucun APK autonome n’est livré. Aucun appareil iOS n’a encore été validé. Voir [VALIDATION.md](VALIDATION.md) pour les résultats détaillés et les limites.

L’application destinée aux utilisatrices doit être une version autonome : installer puis ouvrir le journal, sans compte, serveur à lancer ou réglage technique. Les rappels et le verrouillage biométrique sont facultatifs et désactivés au premier démarrage.

## Démarrer

Prérequis de développement : Node 22.13 minimum (Node 24 LTS recommandé), npm, Android Studio/JDK pour compiler Android localement ; macOS/Xcode pour iOS local, ou EAS pour la compilation iOS depuis Windows. Les comptes et certificats de signature ne sont pas inclus.

```powershell
npm install
npm run dependencies:check
npm run doctor
npm run check
npm run prebuild
npm run android
```

L’installation doit exécuter les scripts des dépendances natives, notamment celui de libsodium. Utiliser `npm ci` pour reproduire les versions du `package-lock.json` existant.

Pour un développement iOS sur Mac : `npm run ios`. Pour EAS, installer le CLI, configurer le projet avec son propre compte et construire les profils de `eas.json` : `eas build --profile development --platform ios`, puis `eas build --profile preview --platform all`. Aucun build distant n’a été lancé dans cette livraison. Les profils `preview` et `production` produisent une application autonome ; le profil `development` nécessite Metro et sert uniquement au développement. Les comptes de signature et la configuration EAS concernent l’équipe de développement, pas les utilisatrices.

**Expo Go ne suffit pas** : SQLCipher et libsodium nécessitent une compilation native. L’application refuse l’ouverture du journal si SQLCipher n’est pas présent.

Vérifications sans téléchargement, avec Node 24 :

```powershell
node scripts/check-core.mjs
node --check plugins/with-private-data.cjs
```

Le premier script utilise un adaptateur cryptographique de test pour contrôler le format et les erreurs. Il ne valide ni Argon2id, ni XChaCha20-Poly1305, ni les appels natifs.

## Données et confidentialité

- Une entrée par date civile `AAAA-MM-JJ`. Flux et spotting sont séparés ; `0` signifie un symptôme explicitement absent et une valeur manquante signifie non renseigné.
- SQLite est configuré avec SQLCipher. Une clé de 256 bits est créée par installation dans SecureStore avec une accessibilité liée à l’appareil sur iOS. Une clé absente ou invalide ne déclenche pas l’effacement d’une base existante.
- Le premier démarrage initialise le journal automatiquement. Une ancienne base reconnue, chiffrée ou non, est reprise sans intervention. Sa copie chiffrée doit être relue avec succès avant le nettoyage de l’original ; une interruption peut être reprise au lancement suivant.
- Les mutations sont sérialisées et transactionnelles. L’import conserve les conflits locaux, reconnaît les doublons et refuse un aperçu devenu obsolète. Le verrouillage ne s’active pas par restauration ; les permissions système restent à configurer sur le téléphone.
- Les configurations natives excluent les données des sauvegardes et transferts système Android et des sauvegardes iOS. Ces règles doivent encore être contrôlées dans les builds de distribution.
- La sauvegarde `.lunea` utilise Argon2id et XChaCha20-Poly1305. La phrase secrète de 12 caractères minimum n’est pas stockée. Voir [le format](src/backup/README.md).
- Les rappels sont locaux et quotidiens, avec un libellé neutre. Ils ne prédisent pas une ovulation. Les estimations de règles exigent trois cycles complets, avec flux renseigné chaque jour ; les observations de fertilité restent des observations saisies.
- Les copies exportées et les PDF partagés échappent à l’effacement dans l’application. Les PDF sont lisibles hors de Lunea ; les fichiers temporaires sont supprimés après partage.

## Organisation

`src/contracts` définit les types et dates civiles ; `src/storage` contient validation, fusion et persistance ; `src/backup` contient le format portable et les sélecteurs de fichiers ; `src/features` contient les écrans et la logique métier. `App.tsx` assure leur intégration. Le stockage actuel conserve un snapshot JSON dans une table chiffrée, avec une version de migration et une révision ; les analyses sont recalculées depuis les observations.

Références : [SQLCipher Expo](https://docs.expo.dev/versions/v55.0.0/sdk/sqlite/), [SecureStore](https://docs.expo.dev/versions/v55.0.0/sdk/securestore/), [libsodium React Native](https://github.com/serenity-kit/react-native-libsodium), [compilation Expo](https://docs.expo.dev/build/setup/).
