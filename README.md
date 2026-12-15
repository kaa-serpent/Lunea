<p align="center">
  <img src="assets/lunea-logo.png" alt="" width="88">
</p>

<h1 align="center">Lunea</h1>

<p align="center">
  <strong>Un journal de cycle gratuit et en français, qui garde vos données sur votre téléphone.</strong><br>
  Android et iOS · Sans compte · Sans abonnement · Hors ligne
</p>

<p align="center">
  <a href="#le-journal-au-quotidien">Fonctionnalités</a> ·
  <a href="#vos-données">Confidentialité</a> ·
  <a href="#lancer-le-projet">Installation</a> ·
  <a href="docs/reprise.md">Guide de reprise</a>
</p>

<p align="center">
  <a href="docs/screenshots/cycle.png"><img src="docs/screenshots/cycle.png" width="31%" alt="Journal au jour 17 du cycle, avec les quatre phases et les prochaines règles estimées au 26 décembre"></a>
  &nbsp;
  <a href="docs/screenshots/calendrier.png"><img src="docs/screenshots/calendrier.png" width="31%" alt="Calendrier de décembre avec les jours de flux observé et les phases estimées en couleur"></a>
  &nbsp;
  <a href="docs/screenshots/analyses.png"><img src="docs/screenshots/analyses.png" width="31%" alt="Analyse de trois cycles de 27, 30 et 27 jours, soit 28 jours en moyenne"></a>
</p>

<p align="center">
  <sub>Journal · Calendrier · Analyses<br>
  Captures sur un Samsung Galaxy S21 avec des données fictives. Cliquez sur une image pour l’agrandir.</sub>
</p>

## Le journal au quotidien

**Comment se passe ma journée ?** Le cercle situe la journée dans le cycle. Notez le flux, les petites pertes, la douleur, la fatigue ou l’humeur. Ajoutez une note libre ou créez vos propres champs. Une journée sans saisie reste distincte d’une journée sans symptôme.

**Quand mes prochaines règles pourraient-elles commencer ?** Enregistrez le premier jour de flux, puis les autres jours de règles. Le journal et le calendrier donnent tout de suite une plage **très approximative**, sans attendre la fin du cycle. Si vous avez noté vos règles du 1er au 5 mars, Lunea affiche un début possible vers le 29 mars, entre le 22 mars et le 5 avril. Le calcul part du 1er mars. La durée des saignements ne permet pas de déduire la durée du cycle.

Au départ, Lunea suppose un cycle de 28 jours. Dès qu’un ou deux cycles complets sont disponibles, leur durée moyenne remplace cette hypothèse. Si le flux manque dans l’historique terminé, le repère revient à 28 jours. Les dates réelles peuvent sortir de la plage affichée. [Comprendre le calcul](docs/planning.md)

**Est-ce que mes symptômes reviennent au même moment ?** Comparez les phases et les habitudes sur 90 jours, 180 jours ou tout l’historique. Par exemple, Lunea peut montrer à quelle fréquence vous avez signalé de la fatigue les jours où vous avez moins dormi. Ces observations ne prouvent pas de lien de cause à effet.

**Mes règles pourraient-elles tomber pendant un voyage ?** Sélectionnez les dates d’un séjour dans le calendrier. Vous pouvez enregistrer le séjour dans le journal chiffré. Le simulateur indique les chevauchements possibles sur les douze prochains mois, avec une marge qui augmente à mesure que l’échéance s’éloigne.

| Pour aller plus loin | Où le trouver |
| --- | --- |
| Localiser une douleur sur la silhouette, suivre le sommeil, le stress, l’énergie, l’activité ou les traitements | [Journal → Santé et habitudes](docs/sante.md) |
| Comparer la courbe de température basale aux observations de glaire cervicale et aux tests LH, ou utiliser les formulaires endométriose, SOPK et périménopause | [Journal → Santé et habitudes](docs/sante.md) |
| Comparer les durées des cycles et préparer un séjour | [Calendrier → Mes 12 prochains mois](docs/planning.md) |
| Comparer deux mois, consulter les fiches santé et préparer un PDF pour une consultation | [Analyses → Bilan mensuel](docs/tendances.md) |
| Activer ou couper les encouragements silencieux du mercredi et du dimanche à 14 h | Plus → Réglages et confidentialité → Petits mots doux |
| Choisir les horaires et les jours des rappels, activer le thème sombre, le mode discret ou le suivi sans règles | Plus → Réglages et confidentialité |

Le [widget Android et iOS](docs/widget-android.md) ouvre le journal. Afficher le jour du cycle sur l’écran d’accueil est facultatif. Le widget revient à son état privé à minuit, avec un délai possible selon le téléphone. Rouvrez Lunea pour actualiser le jour.

> [!IMPORTANT]
> Les projections sur douze mois, les phases futures et les rappels prédictifs demandent au moins trois cycles complets avec le flux renseigné chaque jour. Vous pouvez les mettre en pause. Les dates restent approximatives et ne permettent ni de confirmer une ovulation ni de choisir des jours sans risque de grossesse. Lunea ne pose pas de diagnostic.

## Vos données

**Contraception** propose un comparateur et une sélection de pilules françaises consultables hors ligne. À l’ouverture de **Pilules** ou sur « Actualiser », Lunea vérifie la connexion puis demande directement les trois [flux gynécologiques de l’ANSM](https://ansm.sante.fr/page/flux-rss). Le serveur reçoit l’adresse IP de connexion. Les recherches, les sélections et le journal restent sur le téléphone. La fermeture de la rubrique ou le passage en arrière-plan interrompt la collecte.

Les 100 dernières publications correspondantes sont conservées dans un cache local distinct du journal. Les flux couvrent seulement la journée en cours. L’historique peut donc être incomplet. Les fiches médicales sont intégrées à l’application et ne changent pas avec les flux.

Le journal est chiffré sur l’appareil avec **SQLCipher**. Les analyses sont calculées localement. Le verrouillage facultatif utilise la biométrie ou le code du téléphone. Le mode discret masque le journal au retour dans l’application et les rappels utilisent un texte neutre. Les « Petits mots doux » sont facultatifs et ne citent aucune donnée du journal.

| Fichier | À quoi sert-il ? | À savoir |
| --- | --- | --- |
| [Sauvegarde `.lunea`](src/backup/README.md) | Transférer ou restaurer son journal | Chiffrée avec une phrase secrète de 12 caractères minimum. Lunea ne conserve pas cette phrase. |
| Rapport PDF | Partager une sélection d’observations | Lisible en dehors de Lunea. Vérifiez le contenu avant de le transmettre. |

**Avant de changer de téléphone**, exportez une sauvegarde et conservez votre phrase secrète séparément. Effacer le journal dans l’application ne supprime pas les fichiers déjà exportés.

<details>
<summary>Chiffrement, migrations et restauration</summary>

- La clé de base est créée par installation dans SecureStore et liée à l’appareil sur iOS. Si elle est absente ou invalide, Lunea conserve la base existante.
- La migration vérifie la copie chiffrée avant de nettoyer l’ancienne base. Une interruption peut être reprise au démarrage.
- Les écritures sont transactionnelles. L’import détecte les doublons, préserve les valeurs locales en conflit et refuse un aperçu devenu obsolète. Il ne peut pas activer de nouveaux rappels sur le téléphone.
- Le format de sauvegarde repose sur Argon2id et XChaCha20-Poly1305. Les exclusions des sauvegardes système Android et iOS restent à valider sur les versions de distribution.

</details>

## Lancer le projet

[![Vérification de Lunea](https://github.com/kaa-serpent/Lunea/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/kaa-serpent/Lunea/actions/workflows/check.yml)

### Essayer Lunea sur Android

[Télécharger Lunea Test pour Android ARM64](https://github.com/kaa-serpent/Lunea/actions/runs/49529940307/artifacts/16874430728) · Connexion GitHub requise · Disponible jusqu’au 22 décembre 2026.

Décompressez le ZIP puis ouvrez `Lunea-Test-arm64.apk`. Cette compilation inclut les « Petits mots doux », le comparateur de contraception et l’import CSV et Clue (commit `ff33628`). Elle s’installe à côté de Lunea. Utilisez des données fictives. Chaque compilation utilise une nouvelle clé de test, ce qui empêche la mise à jour directe entre deux essais.

**Version en développement.** Les captures proviennent du client de développement Android. Le démarrage de l’APK sur téléphone et le fonctionnement sur iPhone restent à valider. Voir le [guide de reprise](docs/reprise.md) et les [résultats des essais](VALIDATION.md).

Utilisez Node.js 22.13 ou supérieur (24 LTS recommandé), npm et les outils natifs de la plateforme. **Expo Go ne suffit pas** car SQLCipher et libsodium nécessitent une compilation native.

```sh
git clone https://github.com/kaa-serpent/Lunea.git
cd Lunea
npm ci
npm run dependencies:check
npm run check
npm run prebuild
```

| Plateforme | Prérequis | Première compilation |
| --- | --- | --- |
| Android | Android Studio et JDK | `npm run android` |
| iOS | macOS et Xcode | `npm run ios` |

Une fois le client de développement installé, lancez `npm start` pour démarrer Metro. Laissez les scripts d’installation npm activés pour les dépendances natives.

<details>
<summary>Vérifications et compilation avec EAS</summary>

- `npm run check` lance TypeScript et Vitest. `npm run doctor` vérifie la configuration Expo.
- `npm run test:core` et `node --check plugins/with-private-data.cjs` fonctionnent sans téléchargement avec Node 24. Le premier utilise un adaptateur de test et ne valide pas la cryptographie native.
- Après configuration du projet et de la signature avec EAS CLI, utilisez `eas build --profile development --platform ios` pour le client iOS ou `eas build --profile preview --platform all` pour une distribution interne. Les profils sont définis dans [eas.json](eas.json).

</details>

### Repères dans le code

| Dossier | Responsabilité |
| --- | --- |
| [`src/contracts`](src/contracts) | Types partagés et dates civiles |
| [`src/storage`](src/storage) | Base chiffrée, validation, migrations et fusion |
| [`src/backup`](src/backup) | Sauvegarde portable et restauration |
| [`src/features`](src/features) | Journal, calendrier, analyses, rapports et réglages |
| [`plugins`](plugins) | Confidentialité native et widgets Android et iOS |

[SQLCipher avec Expo](https://docs.expo.dev/versions/v55.0.0/sdk/sqlite/) · [SecureStore](https://docs.expo.dev/versions/v55.0.0/sdk/securestore/) · [libsodium](https://github.com/serenity-kit/react-native-libsodium) · [Compilation Expo](https://docs.expo.dev/build/setup/)
