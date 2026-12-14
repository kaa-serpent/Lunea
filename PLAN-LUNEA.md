# Plan d’implémentation de Lunea

**Pilotage prévu par SOL6.1, avec des sous-agents Terra 5.6.** Les identifiants techniques correspondants seront résolus dans le lanceur au démarrage de l’implémentation. Ce document fixe le découpage et les critères de livraison. Les chemins de code sont proposés pour un dépôt de départ vide.

## Résultat attendu

Lunea est une application gratuite de suivi menstruel pour Android et iPhone. Après installation, le premier lancement, le journal, les analyses, les rappels et l’import/export fonctionnent hors ligne. L’application fonctionne sans compte, sans serveur applicatif, sans publicité et sans télémétrie. La première version est en français.

**Ordre de livraison**

1. **Prototype de portabilité.** Saisir une entrée fictive, produire une sauvegarde chiffrée et la restaurer sur l’autre plateforme, dans les deux sens.
2. **MVP.** Journal, calendrier, analyses de base, rappels discrets, verrouillage facultatif et restauration de toutes les données. Cela suffit pour une bêta utilisable.
3. **V1 complète.** Filtres et comparaisons de cycles, champs personnalisés et rapport PDF de consultation. Ajouter ensuite, selon les retours, la pause des prévisions, le suivi des douleurs et de leur impact, et la saisie de la température basale et des tests LH.

## Choix techniques

- React Native, TypeScript et Expo, avec un build natif de développement dès le premier lot. Choisir au démarrage une version stable d’Expo compatible avec les dépendances, puis verrouiller les versions. Utiliser EAS depuis Windows pour produire le build iOS ou Xcode sur un Mac. Tester le résultat sur un vrai iPhone et un vrai Android. [Compilation avec Expo](https://docs.expo.dev/build/setup/) · [Compilation locale](https://docs.expo.dev/guides/local-app-production/)
- Base privée SQLite via `expo-sqlite` avec `useSQLCipher`. Générer une clé aléatoire par installation et la placer dans le stockage sécurisé système, avec un réglage non migrable quand la plateforme le permet. Vérifier `PRAGMA cipher_version` avant toute écriture de journal. Si l’ouverture échoue ou si la clé manque alors qu’une base existe, afficher une erreur récupérable et préserver la base. [SQLite et SQLCipher](https://docs.expo.dev/versions/latest/sdk/sqlite/#sqlcipher) · [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- Exclure les données sensibles et les clés des sauvegardes système selon les mécanismes de chaque plateforme. Contrôler aussi les fichiers SQLite auxiliaires, les artefacts temporaires et les règles de transfert Android. Sur iOS, compléter l’attribut d’exclusion par une clé liée à l’appareil, puisque cet attribut est une indication au système. Tester la configuration sur les builds de distribution. [Sauvegardes Android](https://developer.android.com/identity/data/autobackup) · [Sauvegardes iOS](https://developer.apple.com/documentation/foundation/optimizing-your-app-s-data-for-icloud-backup?changes=_3_5%2C_3_5)
- Utiliser les sélecteurs de fichiers système et proposer un emplacement sur l’appareil. L’utilisatrice choisit où copier son fichier et peut le transférer par support externe ou via un ordinateur. Les tests de portabilité utilisent des fichiers fictifs et une copie locale. [Sélecteur Expo](https://docs.expo.dev/versions/latest/sdk/document-picker/) · [Fichiers Android](https://developer.android.com/training/data-storage/shared/documents-files) · [Fichiers iOS](https://developer.apple.com/documentation/uikit/uidocumentpickerviewcontroller)

## Contrats à stabiliser avant les lots parallèles

| Contrat | Règle de départ |
| --- | --- |
| Journal | Une entrée par date civile `YYYY-MM-DD`, avec un identifiant stable. Le flux menstruel et le spotting sont représentés séparément. Distinguer une valeur absente d’un symptôme explicitement déclaré absent. |
| Données | Contenu saisi et paramètres portables versionnés. Identifiants stables pour les champs personnalisés. Les analyses et prévisions se recalculent après import. Les clés locales et autorisations système se configurent sur le nouveau téléphone. |
| Stockage | Types communs, interface du journal, méthodes d’aperçu et d’application de l’import, transactions et migrations. Sérialiser les mutations concurrentes. Prévoir des jeux de données fictifs partagés. |
| Dates | Conserver la date choisie et la restaurer telle quelle, même si le fuseau horaire change. Utiliser les horodatages UTC pour les métadonnées d’écriture. |
| Prévisions | Afficher les dates saisies et estimées distinctement. Donner un [repère très approximatif](docs/planning.md) dès le premier flux, en supposant 28 jours au départ. Utiliser ensuite les durées complètes et réserver les projections longues à trois cycles complets au moins. Figer la règle et ses cas limites avant la bêta. Les prévisions servent à anticiper les règles. Les observations de fertilité, si ajoutées, restent des mesures consignées. [CDC](https://www.cdc.gov/contraception/hcp/usspr/standard-days-method.html) |

## Sauvegarde portable `.lunea`

1. **Exporter.** Lire une vue cohérente du journal, des notes, des champs personnalisés et des réglages portables. Chiffrer avant d’écrire le fichier de destination. L’utilisatrice choisit sa phrase secrète et comprend qu’elle sera nécessaire à la restauration.
2. **Définir le format v1.** Versionner séparément le format du fichier et le schéma des données. Enveloppe proposée avec une dérivation de clé Argon2id, un chiffrement authentifié XChaCha20-Poly1305, un sel et un nonce générés par la bibliothèque, et un en-tête authentifié. Le lot A confirme une bibliothèque maintenue qui compile sur les deux plateformes et fige les paramètres après mesure sur appareil. Documenter l’encodage exact de la phrase secrète et prévoir des limites de taille et de coût de dérivation avant déchiffrement. [Dérivation de clé](https://doc.libsodium.org/password_hashing/default_phf) · [Chiffrement authentifié](https://doc.libsodium.org/secret-key_cryptography/aead/chacha20-poly1305/xchacha20-poly1305_construction)
3. **Prévisualiser.** Vérifier l’authenticité et le schéma, puis afficher la période, le nombre d’entrées ajoutées, les doublons et les conflits. Prévoir un message distinct pour une version de fichier inconnue, et un message commun pour une phrase erronée ou un fichier dont l’authentification échoue.
4. **Restaurer.** Dans un journal vide, rétablir les données et les réglages portables. Dans un journal existant, ajouter les nouveaux éléments, ignorer les doublons, conserver les valeurs locales en cas de conflit et afficher les entrées écartées. Revalider l’aperçu si le journal a changé entre-temps. Appliquer le tout en une transaction. Une annulation ou un échec préserve le journal existant.
5. **Terminer.** Recalculer les analyses et remettre en place les rappels autorisés. Éliminer les fichiers temporaires. Documenter les limites de portée de l’effacement lorsque des sauvegardes ou des PDF ont déjà été copiés hors de l’application.

Le PDF de consultation contient une sélection destinée au partage. Son écran de génération indique que le document est lisible en dehors de Lunea. [Génération locale de PDF](https://docs.expo.dev/versions/latest/sdk/print/)

## Lots et responsabilités

| Lot | Responsable prévu | Dépendances | Périmètre et livrable |
| --- | --- | --- | --- |
| **A · Socle** | SOL6.1 | Aucune | Initialiser le projet, les commandes de vérification et les builds de développement. Tenir `package.json`, le lockfile, la configuration Expo/EAS, le routage racine et `src/contracts/`. Valider SQLCipher et le choix de bibliothèque de sauvegarde sur les deux plateformes. |
| **B · Stockage** | Terra 5.6 | A, contrats disponibles | `src/storage/` et migrations. Persistance du journal, transactions, protection de la clé, règles d’effacement et adaptateur de restauration. Toute modification du schéma passe par B. |
| **C · Sauvegarde** | Terra 5.6 | A pour démarrer, B pour intégrer | `src/backup/` et écran de sauvegarde. Format v1, génération et validation des fichiers, aperçu, import et erreurs. Développer avec une interface de stockage simulée pendant B. |
| **D · Journal** | Terra 5.6 | A pour démarrer, B pour intégrer | `src/features/journal/` et `src/features/calendar/`. Saisie, modification, historique, calendrier et états vides. Préparer l’UI avec des données fictives pendant B. |
| **E · Analyses** | Terra 5.6 | A pour la logique, B pour intégrer | `src/features/insights/`. Fonctions pures et tests pour la durée, la variabilité et les plages estimées. V1 complète avec filtres, comparaisons et champs personnalisés en coordination avec B et D. |
| **F · Rappels et confidentialité** | Terra 5.6 | A pour démarrer, B et E pour intégrer | `src/features/reminders/` et `src/features/privacy/`. Rappels locaux facultatifs, libellé neutre, verrouillage biométrique et parcours de suppression. Les modifications de configuration native sont transmises à SOL6.1. |
| **G · Validation et PDF** | Terra 5.6, intégration par SOL6.1 | C et D pour le transfert, E pour le PDF | Scénarios de validation et jeux de données fictifs. Exercices sur Android et iPhone. Après la bêta, rapport PDF produit sur le téléphone, avec choix de la période et des rubriques. |

**Ordonnancement.** SOL6.1 lance A en premier. Dès stabilisation des contrats, lancer B, C, D et E en parallèle. Valider le transfert dès que B et C sont intégrés, avec un écran minimal si nécessaire. Intégrer ensuite le journal et les analyses, puis les rappels et le verrouillage. Le PDF suit la validation du MVP. En cas d’indisponibilité d’un appareil ou d’un build signé, avancer sur les lots indépendants et garder la validation physique ouverte.

**Intégration.** Donner à chaque Terra une branche ou un worktree, un périmètre d’écriture et les tests à exécuter. SOL6.1 est seul responsable des fichiers communs et de l’ordre d’intégration. Chaque lot remet les fichiers modifiés, les décisions prises, les commandes de test, leurs résultats et les cas encore ouverts. Utiliser uniquement des données fictives dans les branches, les builds et les captures de validation.

## Critères d’acceptation du MVP

| Vérification | Critère de réussite |
| --- | --- |
| Hors ligne | Sur les deux plateformes, le build installé démarre une première fois en mode avion. Le journal, le calendrier, les analyses et les fichiers locaux restent utilisables. Une vérification réseau du build en ligne contrôle l’absence de requêtes sortantes de l’application. |
| Chiffrement | Le build de distribution confirme SQLCipher avant toute écriture. Une base sans clé valide reste illisible. Le build traite une clé indisponible sans effacer l’historique. |
| Portabilité | Android vers iPhone et iPhone vers Android réussissent sur appareils réels. Dates, notes, observations et réglages portables sont identiques après restauration, y compris après un changement de fuseau. |
| Restauration | Annulation, phrase erronée, fichier corrompu, format inconnu et interruption laissent le journal intact. Un second import du même fichier ne crée aucun doublon. Les conflits sont comptés et visibles avant application. |
| Journal | Saisie puis correction d’un jour ancien, spotting distinct des règles, symptômes absents distincts des jours sans données. |
| Analyses | Tests reproductibles pour historique court, cycles irréguliers, saisies manquantes et corrections rétroactives. Les dates observées et estimées sont identifiables, y compris sans couleur. |
| Rappels et confidentialité | Libellé neutre sur écran verrouillé, comportement correct sans permission et après changement de prévision. Verrouillage facultatif et suppression confirmée. |
| Accessibilité | Le parcours de saisie et de restauration passe avec le lecteur d’écran et une taille de texte agrandie sur les deux plateformes. |

## Consigne de démarrage pour SOL6.1

> Ouvre le dépôt `kaa-serpent/Lunea` et vérifie son état, puis résous les identifiants de SOL6.1 et Terra 5.6 dans le lanceur. Commence par A et publie les contrats avant de déléguer B, C, D et E. Donne à chaque sous-agent ses chemins, ses dépendances et ses critères d’acceptation. Le premier résultat à démontrer est le transfert chiffré aller-retour sur Android et iPhone. Consigne les résultats par plateforme et garde les validations sur appareil ouvertes tant qu’elles n’ont pas été réalisées.

Sources complémentaires pour les lots [rappels locaux Expo](https://docs.expo.dev/versions/latest/sdk/notifications/) et [verrouillage local Expo](https://docs.expo.dev/versions/latest/sdk/local-authentication/).

