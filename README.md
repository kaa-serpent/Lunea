<p align="center">
  <img src="assets/lunea-logo.png" alt="" width="96">
</p>

<h1 align="center">Lunea</h1>

<p align="center">
  <strong>Le journal de cycle qui vous écoute, sans jamais rien raconter.</strong><br>
  Gratuit, en français, hors ligne. Vos données restent sur votre téléphone.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Android%20%C2%B7%20iOS-B81246?style=flat-square" alt="Android et iOS">
  <img src="https://img.shields.io/badge/100%20%25-hors%20ligne-694097?style=flat-square" alt="100 % hors ligne">
  <img src="https://img.shields.io/badge/sans-compte-116A64?style=flat-square" alt="Sans compte">
  <img src="https://img.shields.io/badge/journal-chiffré-302337?style=flat-square" alt="Journal chiffré">
  <a href="https://github.com/kaa-serpent/Lunea/actions/workflows/check.yml"><img src="https://github.com/kaa-serpent/Lunea/actions/workflows/check.yml/badge.svg?branch=main" alt="Vérification de Lunea"></a>
</p>

<p align="center">
  <a href="#votre-journal-en-quelques-touches">Fonctionnalités</a> ·
  <a href="#vos-données-restent-les-vôtres">Confidentialité</a> ·
  <a href="#essayer-lunea">Essayer</a> ·
  <a href="#développer-lunea">Développer</a>
</p>

<p align="center">
  <img src="docs/readme/hero.svg" width="100%" alt="Trois écrans de Lunea : le calendrier de décembre, le cercle du cycle au jour 17 avec les prochaines règles estimées au 26 décembre, et l’analyse de trois cycles de 27, 30 et 27 jours">
</p>

<p align="center"><sub>Écrans réels de l’application, avec des données fictives. <a href="docs/screenshots">Voir les captures en taille réelle</a>.</sub></p>

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>🔒 Privé par conception</h3>
      Pas de compte, pas de serveur, pas de publicité, pas de traceur. Le journal est chiffré sur l’appareil et peut se verrouiller avec la biométrie.
    </td>
    <td width="33%" valign="top">
      <h3>🌙 Doux et sans jugement</h3>
      Des repères clairs, des mots bienveillants et une incertitude toujours affichée. Lunea ne fait jamais de promesse qu’elle ne peut pas tenir.
    </td>
    <td width="33%" valign="top">
      <h3>📈 Vraiment utile</h3>
      Prévisions, tendances, courbe de température, bilan PDF pour une consultation, fiches santé et comparateur de contraception.
    </td>
  </tr>
</table>

## Votre journal, en quelques touches

<img src="docs/readme/journal.svg" width="100%" alt="Écran de saisie du ressenti avec le flux, la douleur et la fatigue, silhouette pour localiser une douleur, conseil du jour et suivi du sommeil, du stress, de l’énergie et de l’activité">

**Comment se passe ma journée ?** Notez le flux, les petites pertes, la douleur, la fatigue ou l’humeur. Ajoutez une note libre ou créez vos propres champs. Une journée sans saisie reste distincte d’une journée sans symptôme, pour que vos analyses restent justes.

- 🫶 **Carte des douleurs** : touchez les zones douloureuses sur une silhouette, de face ou de dos.
- 😴 **Habitudes** : sommeil, stress, énergie, activité physique et traitements.
- 🌡️ **Fertilité** : température basale, glaire cervicale et tests LH.
- 🩺 **Formulaires dédiés** : endométriose, SOPK et périménopause.
- 💡 **Conseil du jour** : une suggestion qui compare la journée à vos propres habitudes.

[En savoir plus sur le suivi santé](docs/sante.md)

## Anticiper, sans rien promettre

<img src="docs/readme/previsions.svg" width="100%" alt="Cercle des phases du cycle, projection des règles possibles de janvier à juillet avec une marge qui s’élargit, et séjour du 15 au 22 mars qui chevauche une période possible">

**Quand mes prochaines règles pourraient-elles commencer ?** Dès le premier jour de flux, Lunea donne une plage **très approximative**. Si vous avez noté vos règles du 1er au 5 mars, elle affiche un début possible vers le 29 mars, entre le 22 mars et le 5 avril. Au départ, Lunea suppose un cycle de 28 jours. La moyenne de vos cycles complets remplace ensuite cette hypothèse.

**Mes règles pourraient-elles tomber pendant un voyage ?** Sélectionnez les dates d’un séjour dans le calendrier. Le simulateur signale les chevauchements possibles sur les douze prochains mois, avec une marge qui grandit à mesure que la date s’éloigne.

> [!IMPORTANT]
> Les projections sur douze mois, les phases futures et les rappels prédictifs demandent au moins trois cycles complets, avec le flux renseigné chaque jour. Vous pouvez les mettre en pause. Les dates restent approximatives. Elles ne permettent ni de confirmer une ovulation ni de choisir des jours sans risque de grossesse. [Comprendre le calcul](docs/planning.md)

## Comprendre ce qui revient

<img src="docs/readme/tendances.svg" width="100%" alt="Inconfort émotionnel et énergie moyens par phase, grille de la douleur par jour du cycle, courbe de température basale avec tests LH et glaire, symptôme récurrent avant les règles et repères à discuter avec un professionnel">

**Est-ce que mes symptômes reviennent au même moment ?** Comparez vos phases et vos habitudes sur 90 jours, 180 jours ou tout l’historique.

- 🎨 **Humeur et énergie par phase** et **grille des symptômes** du 1er au 35e jour du cycle.
- 🔁 **Ce qui revient** : un symptôme présent avant les règles sur plusieurs cycles est mis en avant.
- 🔗 **Habitudes et symptômes** : par exemple, la fréquence de la fatigue les jours où vous avez moins dormi. Ces observations ne prouvent pas de lien de cause à effet.
- 🩺 **À en parler à un professionnel ?** Des repères descriptifs signalent les cycles très courts ou très longs, les règles longues, le flux abondant ou les douleurs fortes répétées.

[En savoir plus sur les tendances](docs/tendances.md)

## Préparer une consultation

<img src="docs/readme/bilan.svg" width="100%" alt="Bilan mensuel de novembre comparé à octobre, avec la durée du cycle, les jours de règles et la fréquence des symptômes, bouton de partage en PDF et quinze fiches santé">

Le **bilan mensuel** compare un mois au précédent : durée du cycle, jours de règles, flux abondant et fréquence de chaque symptôme. Retirez ce que vous ne voulez pas montrer, puis partagez-le en **PDF**.

Les **15 fiches santé** expliquent le cycle, les règles irrégulières, l’endométriose, le SOPK, la périménopause ou la contraception d’urgence. Elles indiquent aussi les signes qui doivent amener à consulter. Elles sont lisibles sans connexion.

## La contraception, en clair

<img src="docs/readme/contraception.svg" width="100%" alt="Comparateur de l’implant, du DIU au cuivre et du préservatif externe avec leur efficacité, fiche de la pilule Leeloo et veille ANSM">

- 🤝 **Contraception masculine en avant** : le préservatif externe passe en premier, avec un filtre dédié : porté par le partenaire, il n’a aucun effet sur votre corps. Le retrait est clairement déconseillé. La rubrique présente aussi les pistes masculines peu connues et pas encore autorisées en Europe : gel injecté dans les canaux déférents, pilule sans hormones, gel hormonal et méthodes thermiques. Pour chacune, elle donne les effets rapportés dans les essais et une source.
- ⚖️ **Comparateur de 17 méthodes** : efficacité courante et théorique, rythme, prix indicatif et protection contre les IST. Comparez jusqu’à trois méthodes côte à côte.
- 💊 **15 pilules françaises** : composition, effets indésirables cités par la notice et conduite à tenir en cas d’oubli. Ces fiches fonctionnent hors ligne.
- 📰 **Veille ANSM** : à l’ouverture de la rubrique **Pilules**, Lunea consulte les [flux publics de l’ANSM](https://ansm.sante.fr/page/flux-rss). C’est le seul appel réseau de l’application. Le serveur reçoit l’adresse IP. Vos recherches et votre journal restent sur le téléphone.

## Douceur et discrétion

<img src="docs/readme/douceur.svg" width="100%" alt="Écran verrouillé avec la notification « Un petit mot : vous avez le droit d’aller à votre rythme », widgets Lunea privé et jour du cycle, réglages du verrouillage et du mode discret">

- 💌 **Petits mots doux** : le mercredi et le dimanche à 14 h, un message bienveillant et silencieux, adapté à votre ressenti. Ils ne citent jamais votre journal et se désactivent en une touche.
- 🔔 **Rappels** : choisissez les jours et les horaires. Les notifications utilisent un texte neutre.
- 🙈 **Mode discret** : le journal se masque quand vous revenez dans l’application.
- 🏠 **Widget Android et iOS** : un raccourci privé par défaut. Le jour du cycle s’affiche seulement si vous l’autorisez, et le widget redevient privé à minuit. [Détails](docs/widget-android.md)
- 🚫 **Suivi sans règles** : il masque le cercle et les prévisions. La saisie d’un saignement reste possible.

## À votre image

<img src="docs/readme/themes.svg" width="100%" alt="Le cercle du cycle dans les thèmes Clair, Prune et Sombre">

Clair, Prune ou Sombre, ou le thème de votre téléphone. Les rapports imprimés gardent un fond clair.

## Vos données restent les vôtres

<img src="docs/readme/donnees.svg" width="100%" alt="Journal chiffré sur l’appareil, sans serveur ni compte, sauvegarde chiffrée .lunea pour changer de téléphone et import depuis Clue, Flo, Drip, Natural Cycles ou un fichier CSV">

Le journal est chiffré sur l’appareil avec **SQLCipher** et toutes les analyses sont calculées localement. Le verrouillage facultatif utilise la biométrie ou le code du téléphone.

| Fichier | À quoi sert-il ? | À savoir |
| --- | --- | --- |
| [Sauvegarde `.lunea`](src/backup/README.md) | Changer de téléphone ou restaurer votre journal | Chiffrée avec une phrase secrète de 12 caractères minimum, que Lunea ne conserve pas. Envoyez-la par le partage du téléphone. |
| Import d’une autre application | Récupérer votre historique depuis Drip (CSV), Natural Cycles, Clue ou Flo | Expérimental : les formats n’ont pas encore été vérifiés sur des exports réels. Un aperçu s’affiche avant la fusion. |
| Rapport PDF | Partager une sélection d’observations | Lisible en dehors de Lunea. Vérifiez son contenu avant de l’envoyer. |

**Avant de changer de téléphone**, exportez une sauvegarde et conservez votre phrase secrète séparément. Effacer le journal dans l’application ne supprime pas les fichiers déjà exportés.

<details>
<summary>Chiffrement, migrations et restauration</summary>

- La clé de la base est créée à chaque installation dans SecureStore. Sur iOS, elle est liée à l’appareil. Si elle est absente ou invalide, Lunea conserve la base existante.
- La migration vérifie la copie chiffrée avant de nettoyer l’ancienne base. Une interruption peut être reprise au démarrage.
- Les écritures sont transactionnelles. L’import détecte les doublons, préserve les valeurs locales en conflit et refuse un aperçu devenu obsolète. Il ne peut pas activer de nouveaux rappels sur le téléphone.
- Le format de sauvegarde repose sur Argon2id et XChaCha20-Poly1305. Les exclusions des sauvegardes système Android et iOS restent à valider sur les versions de distribution.
- La veille ANSM est conservée dans un cache local distinct du journal (100 publications au maximum). Fermer la rubrique ou passer en arrière-plan interrompt le téléchargement.

</details>

## Ce que Lunea ne fait pas

Lunea est un journal, pas un dispositif médical. Elle **ne pose pas de diagnostic**, **ne confirme pas une ovulation** et **ne doit pas servir de contraception**. Elle ne propose pas de mode partenaire, grossesse ou post-partum. Les fiches santé ne remplacent pas une consultation.

## Essayer Lunea

**Version en développement.** Les captures proviennent du client de développement Android. Le démarrage de l’APK sur téléphone et le fonctionnement sur iPhone restent à valider. Voir le [guide de reprise](docs/reprise.md) et les [résultats des essais](VALIDATION.md).

**Android :** [télécharger Lunea Test pour Android ARM64](https://github.com/kaa-serpent/Lunea/actions/runs/49529940307/artifacts/16874430728). Une connexion GitHub est requise et le lien est disponible jusqu’au 22 décembre 2026.

Décompressez le ZIP, puis ouvrez `Lunea-Test-arm64.apk`. Cette version de test s’installe à côté de Lunea. Utilisez des données fictives : chaque compilation utilise une nouvelle clé de test, ce qui empêche la mise à jour directe d’un essai à l’autre.

## Développer Lunea

Lunea est construite avec Expo 55, React Native 0.83 et TypeScript. Utilisez Node.js 22.13 ou supérieur (24 LTS recommandé), npm et les outils natifs de la plateforme. **Expo Go ne suffit pas**, car SQLCipher et libsodium nécessitent une compilation native.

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

| Dossier | Responsabilité |
| --- | --- |
| [`src/contracts`](src/contracts) | Types partagés et dates civiles |
| [`src/storage`](src/storage) | Base chiffrée, validation, migrations et fusion |
| [`src/backup`](src/backup) | Sauvegarde portable, restauration et imports |
| [`src/features`](src/features) | Journal, calendrier, analyses, contraception, rappels, rapports et réglages |
| [`plugins`](plugins) | Confidentialité native et widgets Android et iOS |

[SQLCipher avec Expo](https://docs.expo.dev/versions/v55.0.0/sdk/sqlite/) · [SecureStore](https://docs.expo.dev/versions/v55.0.0/sdk/securestore/) · [libsodium](https://github.com/serenity-kit/react-native-libsodium) · [Compilation Expo](https://docs.expo.dev/build/setup/)

<p align="center"><sub>Les illustrations des fonctionnalités sont des maquettes réalisées avec des données fictives. Les captures réelles se trouvent dans <a href="docs/screenshots">docs/screenshots</a>.<br>
  Pour régénérer les illustrations : <code>python3 scripts/readme-illustrations.py</code>.</sub></p>
