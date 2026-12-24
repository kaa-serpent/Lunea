# Validation de Lunea

## 24 décembre 2026 · Application web (branche `pwa`)

Lots A à G intégrés, données fictives uniquement. **Aucun essai sur un vrai iPhone ou Android pour l'instant.**

| Contrôle | Résultat |
| --- | --- |
| Tests unitaires | 170 réussis |
| Parcours Playwright, Chromium (Pixel 7) et WebKit (iPhone 14) sur Mac | 201 réussis, 7 ignorés car propres à l'autre plateforme |
| Mêmes parcours dans GitHub Actions (Linux) | Réussis, sauf la fermeture brutale d'une page figée, non essayée avec WebKit |
| Image Docker dans GitHub Actions | 29 contrôles HTTP réussis, relais essayé avec un faux serveur ANSM |
| Déploiement et retour arrière | 36 essais réussis sur un **système simulé** |

- **Persistance :** le journal est retrouvé après rechargement et après fermeture complète du navigateur, avec un profil enregistré sur disque.
- **Navigation privée :** WebKit perd le journal en cours d'usage (8 essais sur 8, contre aucun sur 8 avec un profil sur disque). Lunea ne doit pas être utilisée ainsi.
- **Après un téléchargement :** le WebKit de Playwright peut perdre une valeur écrite aussitôt dans `localStorage`, même sans le code de Lunea (16 essais sur 24). Le journal, dans IndexedDB, n'a pas été touché. Sur iPhone, vérifier que la date de dernière sauvegarde reste affichée après confirmation.
- **Hors ligne :** l'app se recharge et prépare une sauvegarde, serveur arrêté.

- **Verrouillage :** activation, mauvaise phrase, changement, retrait, phrase oubliée et effacement complet sont essayés dans l'app exportée. La mise en arrière-plan et le clavier du téléphone sont simulés.
- **Relecture indépendante :** aucun défaut bloquant, quatre importants et cinq mineurs, tous corrigés. Les plus graves : la saisie du matin remplaçait celle de la veille si l'app était restée ouverte, et une saisie non enregistrée disparaissait si le téléphone fermait l'app.
- **Échec non expliqué :** l'essai « un brouillon commencé avant minuit » a échoué une fois sous WebKit, puis n'a jamais échoué de nouveau dans plus de 400 essais.

**Non vérifié :** double retour Android avec un brouillon, notifications Android réelles, ajout du calendrier et impression sur téléphone, installation réelle, mode avion, partage de fichiers, durée d'Argon2id sur téléphone, lecteurs d'écran et conservation après sept jours sans ouverture. La liste complète est dans la section 7 de [PLAN-PWA.md](PLAN-PWA.md).

> Les sections suivantes concernent l'ancienne application native (tag `native-final`). Elles ne valident pas la version web.

## 14 décembre 2026 · Galaxy S21, Android 15

Vérification dans le client de développement avec des données fictives en mémoire, en affichant les composants du projet dans un écran de test isolé.

- La sélection de « Bassin droit » puis « Ventre » est conservée au passage à la vue de dos et à l’ajout de « Bas du dos ».
- La courbe du 1er au 14 décembre présente une rupture le jour sans température. Toucher la ligne du 1er décembre sélectionne le bon point avec 36,4 °C et les observations LH et glaire.
- Cinq jours de flux dès le 1er décembre donnent le 29 décembre comme estimation très approximative, entre le 22 décembre et le 5 janvier.
- Le conseil sommeil compare 5 heures à une médiane personnelle de 8 heures calculée sur 13 jours.

Le journal réel n’a reçu aucune saisie de test. L’envoi des rappels, la persistance des événements et les widgets sur le lanceur doivent encore être vérifiés. La compilation et les essais iOS restent à réaliser sur Mac et iPhone.

## 14 décembre 2026 · Compilation Android

La [compilation GitHub Actions](https://github.com/kaa-serpent/Lunea/actions/runs/49258238487) du commit `1cc6711` a produit un APK ARM64. Les contrôles de signature, de l’identifiant `app.lunea.mobile.preview` et de la présence du bundle JavaScript ont réussi. L’archive inclut la somme SHA-256. Le téléchargement vers le poste de test a échoué avant l’installation. Le démarrage hors ligne reste à vérifier.

Après les essais sur le S21, le client de développement a redémarré sur le bundle complet actualisé. Le module natif du nouveau widget nécessite une nouvelle installation de test.

## Historique des validations précédentes

État au 13 décembre 2026. Utiliser uniquement des données fictives pour ces essais.

## Verrouillage par code ou biométrie

- Le verrouillage utilise l’authentification native du téléphone : biométrie ou code PIN, schéma ou mot de passe système. Lunea ne stocke aucun code supplémentaire.
- L’absence de matériel biométrique ou de biométrie enregistrée ne bloque plus la demande d’authentification. Seul un succès du système permet d’activer le verrouillage ou d’ouvrir le journal.
- Tests automatisés : authentification réussie avec ou sans biométrie ; annulation, échec, absence de code, blocage et exception native refusent l’accès. Ces tests simulent les API natives.
- À vérifier sur Android et iOS : activer le verrouillage avec seulement un code système, relancer et déverrouiller ; répéter avec biométrie et recours au code. Vérifier annulation, téléphone sans verrouillage configuré et retour d’arrière-plan. Aucun essai physique de cette correction n’est revendiqué.

## Refonte du démarrage sans configuration

- Stockage local SQLCipher conservé : aucune configuration demandée à l’utilisatrice. La clé est gérée par le stockage sécurisé du téléphone.
- Initialisation et migration regroupées dans `src/storage/database.ts`. Une ancienne base reconnue est lue, validée et copiée dans une base chiffrée ; la révision, les entrées, les champs et les réglages sont conservés.
- La copie doit être relue avec une nouvelle connexion portant la clé avant tout nettoyage de l’original. Un reçu durable permet de reprendre une interruption, y compris pendant le nettoyage des fichiers auxiliaires.
- Clé absente/invalide, version inconnue, structure inattendue ou copies divergentes : les données restent conservées, sans réinitialisation automatique.
- L’écran de démarrage affiche un message en français et un bouton de reprise ; les détails techniques restent dans la console de développement.
- `npm run check` : TypeScript et 44 tests Vitest réussis, dont 25 sur le démarrage/stockage et 6 sur les sauvegardes. Les tests de stockage utilisent de vraies transactions SQLite via Node ; les API de téléphone et le chiffrement natif sont simulés. Le test du contrat libsodium exécute le wrapper JavaScript natif réellement installé, avec une primitive cryptographique simulée.
- L’effacement explicite exige d’abord la suppression des anciennes copies autorisées par le reçu de migration. Si ce nettoyage échoue, l’effacement est refusé et le journal courant reste conservé.
- Les neuf vérifications du socle et la syntaxe du plugin natif réussissent. La vérification des versions Expo hors ligne réussit avec l’avertissement de fiabilité d’Expo ; sa vérification en ligne rencontre une erreur réseau `EACCES`.
- Le Galaxy S21 a été reconnecté : voir les résultats natifs ci-dessous. Aucun build ou appareil iOS n’a été validé.
- La compilation Android autonome a été tentée avec Gradle 8.13 et JDK 17. Les dépendances Maven manquantes ont été récupérées dans un dépôt local et les NDK installés ont été copiés dans `.build` sans changer leurs versions. La dernière tentative atteint 226 tâches, puis échoue sur `java.nio.file.AccessDeniedException` pour `imagepipeline-okhttp3-3.6.0-api.jar` dans le cache Gradle. Aucun APK autonome n’a été produit ou installé. Les deux tâches lint vital ont été exclues uniquement pour cet essai local ; aucun résultat lint n’est revendiqué. Journal : `.build/release-targeted.log`.
- Les exports de production Expo Android et iOS réussissent : bundles Hermes générés dans `.build/export-android` et `.build/export-ios`. Cela vérifie le code embarqué, pas la compilation des modules natifs ou leur exécution sur téléphone.

## Nouvel essai réel sur Galaxy S21 reconnecté

- Android 15/API 35, client de développement déjà installé, bundle courant chargé par USB/Metro. Ce résultat ne certifie pas le démarrage d’un APK autonome hors ligne.
- Correction d’une différence native : Android fournit le répertoire SQLite sous forme de chemin brut ; les appels FileSystem reçoivent désormais une URI `file://`. Les fichiers existants sont ainsi détectés et les protections de clé absente s’appliquent réellement.
- Migration automatique réussie. Seule `lunea.encrypted.db` reste présente. Son en-tête n’est pas celui d’une base SQLite en clair et elle se rouvre avec SQLCipher après arrêt complet du processus.
- Journée fictive du `1901-01-01` : flux léger et note de test enregistrés ; après arrêt forcé et relance, la note est relue. Cette journée est ensuite supprimée. Le journal de test final contient zéro journée.
- Calendrier, analyses et réglages s’ouvrent. Les rappels et le verrouillage biométrique n’ont pas été activés pendant ces essais.
- PDF généré : le sélecteur de partage affiche le fichier. Partage annulé sans envoi ; absence du fichier temporaire vérifiée ensuite dans le cache.
- Sauvegarde : correction du type des données authentifiées attendu par le wrapper natif libsodium 1.7 (chaîne UTF-8). Le format `.lunea` v1 reste identique.
- Fichier chiffré créé dans un dossier de test via le sélecteur Android, réouvert avec la phrase de test, déchiffré jusqu’à l’aperçu puis restauré : « Restauration terminée : 0 journées ajoutées. ». Cet aller-retour porte sur un journal vide ; le transfert de données complètes entre Android et iPhone reste à valider.
- Correction du retour d’arrière-plan : la protection de confidentialité masque les écrans sans démonter leurs composants. L’aperçu de restauration et son résultat restent présents au retour du sélecteur natif. Le contenu masqué reste inaccessible aux interactions et aux lecteurs d’écran ; les contrôles biométriques et de capture restent en place.
- Fichier et dossier de sauvegarde de test supprimés après l’essai. Aucune donnée envoyée par messagerie ou vers un service externe.

## Essai sur téléphone du 13 décembre 2026

- Appareil : Samsung Galaxy S21 (`SM-G991B`), Android 15/API 35, connexion USB.
- `npm run check` : TypeScript et 18 tests Vitest réussis.
- Le client de développement déjà installé démarre et charge le bundle Metro.
- L'ouverture du journal échoue : `file is not a database`. SQLCipher est disponible, mais la base existante possède l'en-tête SQLite non chiffré.
- Correction du stockage : les transactions utilisent désormais la connexion portant la clé SQLCipher. L'API exclusive Expo ouvrait une nouvelle connexion sans cette clé. La file du dépôt continue de sérialiser lectures et écritures.
- La base existante et sa clé sont conservées. Aucune suppression, réinitialisation ou migration n'a été exécutée. Une migration de cette base reste nécessaire avant de tester les écrans et la persistance sur cet appareil.

Le tableau ci-dessous décrit la validation initiale, antérieure à cet essai.

| Contrôle | Résultat dans cette session |
| --- | --- |
| Dates civiles, changement d’heure et années bissextiles | Réussi avec Node |
| Schéma, doublons, conflits et restauration des réglages | Réussi avec Node |
| Historique court, pause, flux manquant, spotting distinct | Réussi avec Node |
| HTML du PDF : filtrage des notes et échappement | Réussi avec Node |
| Enveloppe de sauvegarde : aller-retour Unicode, altération, version et coût excessif | Réussi avec adaptateur de test ; aucun test de sodium natif |
| Syntaxe du plugin natif | Réussi avec Node |
| Règles du plugin sur fixtures Android/iOS | Réussi par le lot socle ; pas de prebuild exécuté |
| Installation npm et lockfile | Bloqués par DNS ; tentative réelle en échec ENOTFOUND |
| TypeScript, Vitest, résolution des versions Expo et JSX | Non exécutés, dépendances indisponibles |
| Android : compilation et installation | Non exécutées |
| iOS : compilation, signature et installation | Non exécutées |
| SQLCipher, permissions, biométrie et sauvegardes système réelles | Non vérifiés sur appareils |
| Transfert Android → iPhone et iPhone → Android | Non exécuté |

## Premier essai de portabilité

1. Installer un build natif sur chaque appareil. Vérifier l’ouverture SQLCipher avant toute saisie et le premier démarrage du build autonome en mode avion.
2. Saisir une journée fictive : date ancienne, flux léger, spotting déclaré, douleur explicitement absente, note accentuée et champ personnalisé. Ajouter un réglage portable.
3. Exporter un fichier `.lunea` avec une phrase secrète connue de test. Vérifier qu’aucune note n’est lisible dans le fichier. Mesurer la durée et la mémoire de la dérivation 3 itérations/64 Mio sur le téléphone le moins puissant pris en charge.
4. Copier le fichier localement via ordinateur/support externe sur l’autre appareil. Restaurer via aperçu puis confirmer. Comparer dates, valeurs nulles/absentes, notes, champs et réglages. Vérifier que les permissions et la biométrie restent locales.
5. Réimporter : aucun doublon. Modifier la journée localement puis réimporter : conflit visible, valeur locale conservée. Modifier le journal entre aperçu et application : opération refusée, nouvel aperçu nécessaire.
6. Faire le même transfert dans l’autre sens puis avec un fuseau horaire différent. Consigner modèles, OS, identifiant du build et résultats.

## Avant la bêta

- Vérifier phrase incorrecte, fichier corrompu, version inconnue, coût hostile, annulation et arrêt de l’app pendant la restauration. Le journal existant doit rester intact.
- Inspecter la base sans clé, tester une clé invalide et une clé indisponible : aucune réinitialisation. Vérifier aussi les fichiers SQLite auxiliaires.
- Contrôler les sauvegardes cloud et le transfert appareil à appareil des builds de distribution Android/iOS. Vérifier la clé non migrable et les attributs natifs d’exclusion.
- Relever les requêtes réseau d’un build de distribution lancé en ligne puis hors ligne. Aucun appel applicatif sortant attendu ; ne pas confondre le client de développement avec le build autonome.
- Tester le refus des notifications, leur activation, le changement d’heure, la suppression, la relance et le libellé sur écran verrouillé.
- Tester la biométrie annulée, le retour arrière-plan, le sélecteur d’apps, les captures et l’indisponibilité des données biométriques.
- Tester lecteur d’écran, texte agrandi, clavier et correction d’une journée ancienne. Contrôler le PDF réel et la suppression du fichier temporaire après partage.

La sortie des lots de code ne clôt pas ces critères. Aucun résultat de test physique n’est présumé.
