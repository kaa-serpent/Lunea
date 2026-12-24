# Reprendre Lunea · 15 décembre 2026

## Périmètre

Application mobile gratuite, locale, sans compte ni abonnement. Les modes partenaire, grossesse et post-partum sont explicitement exclus. Les prévisions sont des repères indicatifs. Ne pas les utiliser comme contraception ou pour confirmer une ovulation. Les profils de suivi ne posent aucun diagnostic.

## Où reprendre

| Parcours | Disponible dans le code | Limite et prochaine vérification |
| --- | --- | --- |
| [Journal et santé](sante.md) | Notes chiffrées, 16 observations, six formulaires dont endométriose, SOPK, périménopause et fertilité. Douleurs par zone avec graphique dans Analyses. | Silhouette de face et de dos, liste accessible et courbe de température sur 14 jours avec observations LH et glaire. Tester le clavier décimal et la persistance après relance. |
| [Calendrier](planning.md) | Premier début très approximatif dès la saisie des règles, puis horizon de douze mois après trois cycles complets avec incertitude progressive, variations de durée et simulation de séjour ou d’événement. | Dates temporaires sauf enregistrement explicite dans le calendrier chiffré. Pas d’accès à l’agenda du téléphone. Tester les périodes chevauchant deux années et les corrections rétroactives. |
| [Analyses et conseils](tendances.md) | Symptômes par phase, récurrences prémenstruelles, comparaisons sommeil, stress, sport et énergie, bilan du mois terminé et PDF, conseils et bibliothèque. | Résumé mensuel automatique dans Analyses et rappel facultatif le premier du mois. Les comparaisons sont descriptives. Faire relire les contenus de santé et les seuils avant diffusion. Tester le partage et l’effacement du PDF temporaire. |
| Plus → Réglages | Thèmes clair, prune, sombre et selon le téléphone. Mode sans règles, pause, mode discret et authentification. | Le mode discret masque au retour, le verrouillage protège l’accès. Contrôler le retour depuis un sélecteur de fichiers, les grands caractères, les contrastes et la barre système. |
| Rappels personnels | Préparation des protections, symptômes prémenstruels récurrents, contraception, traitement, bilan mensuel et rendez-vous ponctuel. Texte générique. | Sept horaires personnalisés partagés entre contraception et traitement, avec jours de la semaine au choix. Les anciens rappels quotidiens peuvent être retirés séparément. La livraison dépend du système. Tester refus de permission, fuseaux horaires, reprise après redémarrage, pause, suppression et effacement complet. |
| [Import depuis une autre application](../src/backup/README.md) | Plus → Sauvegarde. CSV de Drip ou colonnes courantes, `Daily Entries.csv` de Natural Cycles, `measurement.json` de Clue, JSON de Flo (jours de règles seulement). Même aperçu et même fusion que la restauration `.lunea`. | **Aucun format n’a été vérifié sur un export réel.** Voir la section « Imports ». Tester sur un téléphone avec des fichiers fictifs. |
| [Widgets Android et iOS](widget-android.md) | Raccourci privé par défaut, jour du cycle et progression sur consentement local. | Retour à l’affichage privé à minuit, sous réserve des délais système. Rouvrir Lunea pour actualiser. Tester sur les deux plateformes. |

## Architecture et points de vigilance

- `App.tsx` combine la préférence de pause et le mode sans règles pour les écrans, tout en conservant la préférence de pause enregistrée. `src/ui.tsx` expose le thème React. Les rapports imprimés gardent un fond clair.
- `src/contracts/index.ts` conserve le schéma 1 avec des options facultatives. `src/storage/validation.ts` valide les données au chargement et à l’import. Les champs santé et la journée sont enregistrés dans la même transaction. Une absence de saisie reste distincte d’un zéro.
- `src/features/reminders/plan.ts` calcule les prochaines échéances. `index.ts` synchronise les notifications locales en série au chargement et après modification. La restauration garde les activations locales. Le prochain rappel prémenstruel exige une estimation et des récurrences documentées. Ne pas s’appuyer sur ces notifications comme seul moyen de suivre un traitement.
- `plugins/with-ios-widget.cjs` ajoute la cible `LuneaWidget` à Xcode. SwiftUI et WidgetKit sont dans `plugins/widget-ios`. Aucun accès du widget à la base. Vérifier la signature de `app.lunea.mobile.widget`, l’intégration dans l’app et les numéros de build en archive Release. Sous Windows, seul le projet généré a été testé, sans compilation Swift.

## Imports depuis d’autres applications

Le code est dans `src/backup` (`csvImport.ts`, `clueImport.ts`, `floImport.ts`). `pickCsv` dans `index.ts` choisit le lecteur d’après le contenu : JSON avec `operationalData` pour Flo, autre JSON pour Clue, sinon CSV. Chaque lecteur est un module pur, renvoie un instantané portable et un rapport affiché dans l’aperçu, puis passe par `previewImport` et `applyImport`. Les valeurs locales sont conservées en cas de conflit et les réglages ne sont jamais modifiés. Le détail de chaque format est dans `src/backup/README.md`.

| Source | Fichier à choisir | Importé | Fiabilité du format |
| --- | --- | --- | --- |
| Drip | Export CSV | Flux, spotting, température, glaire, douleurs, humeur, notes | Colonnes relevées dans le code source de Drip, aucun fichier réel vu |
| Colonnes courantes | CSV français ou anglais | Date, flux, douleur, fatigue, notes, température | Alias de colonnes choisis, pas un format d’application |
| Natural Cycles | `Daily Entries.csv` de l’archive CSV | Température (°F convertis), règles, spotting, crampes, dos, maux de tête, nausées | D’après un script R tiers, noms non confirmés, page d’aide illisible (403) |
| Clue | `measurement.json`, à décompresser d’abord (archive protégée par mot de passe) | Flux, spotting, température, glaire, douleurs, fatigue, humeur et étiquettes en notes | D’après un convertisseur tiers, format des dates inconnu |
| Flo | JSON obtenu par demande au support | Jours de règles, flux « moyen » | Seul `operationalData.cycles` avec `period_start_date` et `period_end_date` est attesté |

Points de vigilance :

- Les intensités inconnues sont fixées arbitrairement (douleur et fatigue « léger », flux « moyen » pour Flo et pour les règles sans quantité chez Natural Cycles). L’aperçu le signale. Ne pas présenter ces valeurs comme des mesures.
- Les dates `JJ/MM/AAAA` sont lues jour/mois, sauf si un jour dépasse 12 en deuxième position. Les dates futures sont ignorées.
- Non importés : contraception, vie sexuelle, cycles exclus, et les colonnes ou clés non vérifiées (glaire et LH de Natural Cycles, symptômes de Flo).
- Prochaine étape : obtenir des exports fictifs ou anonymisés de chaque application, ou seulement leurs noms de colonnes ou de clés, sans valeur, pour confirmer les formats. Ne jamais déposer d’export personnel dans le dépôt.
- Sur téléphone, tester le sélecteur de fichiers pour les types CSV et JSON, la suppression du fichier copié dans le cache, un fichier de plus de 5 Mio et l’aperçu avant application.

## Changer de téléphone

Plus → Sauvegarde → « Changer de téléphone » : quatre étapes, puis `shareBackup` (`src/backup/index.ts`) crée le fichier `.lunea` chiffré dans le cache et ouvre la feuille de partage du système (AirDrop, Partage à proximité, câble, messagerie). Le fichier temporaire est supprimé à la fermeture. Lunea n’ouvre aucun réseau. À tester sur appareils réels : feuille de partage Android et iOS, annulation, phrases différentes, fichier reçu par messagerie puis restauration, rappels et verrouillage à reconfigurer.

## Accessibilité

Tous les titres (`styles.title`, `styles.subtitle`) portent le rôle « titre ». Sur Android, le bouton retour ramène d’un outil (Réglages, Sauvegardes, Rapport) à « Mon espace », puis d’un onglet au Journal ; seul le Journal laisse le système quitter l’application. Les onglets ont un libellé lu sans césure et leur texte plafonne à 130 % de la taille système. Les barres de zones douloureuses sont lues comme une seule ligne. Contrastes calculés (WCAG AA, texte normal ≥ 4,5) : ils passent pour les trois thèmes. À contrôler sur appareil avec TalkBack et VoiceOver, puis aux plus grandes tailles de texte.

## Petits mots doux

Dans Plus → Réglages et confidentialité, activer cette option indépendante, désactivée par défaut. Les notifications locales sont programmées sur 14 jours au chargement du journal et après chaque modification. Sans nouvelle ouverture ni modification, elles s’arrêtent ensuite. Le mercredi et le dimanche à 14 h, le message privilégie l’inconfort émotionnel renseigné le jour même. Un zéro explicite invite à savourer un moment agréable. Sans saisie, la phase du cercle oriente le choix des mots si elle est disponible. Les modes discret et verrouillé utilisent toujours une phrase générale.

Le catalogue de `src/features/reminders/messages.ts` contient 77 messages répartis en sept groupes de onze. La rotation dépend de la date, sans stockage supplémentaire. Chaque groupe compte un nombre impair de variantes pour que les mercredis seuls ou les dimanches seuls parcourent aussi toute la liste.

Sur téléphone, vérifier le refus de permission, la bannière fermable de dix secondes dans l’app, la notification silencieuse en arrière-plan et l’annulation des prochaines échéances après désactivation. L’heure de livraison et l’affichage en bannière système dépendent du téléphone. Utiliser une nouvelle compilation après le commit 1cc6711.

## Validation et prochaine session

1. Depuis un clone propre avec Node 24, exécuter `npm ci`, `npm run test:core` et `npm run check`. Le 15 décembre, TypeScript, 132 tests Vitest et les 10 contrôles du cœur passent.
2. Exécuter `npx expo export --platform all` pour contrôler les bundles. Un export Metro ne produit ni APK ni IPA.
3. Dans une copie de travail de test, lancer `npm run prebuild` puis `npm run android`, ou `npm run ios` sous macOS. Les dossiers natifs sont générés. Éviter de régénérer par-dessus des adaptations locales non sauvegardées. Expo Go ne fournit pas SQLCipher et libsodium.
4. Sur une installation de test, utiliser exclusivement des données fictives. Vérifier les cas des tableaux et les scénarios détaillés dans chaque fiche. Conserver la protection des captures. Consulter VALIDATION.md pour les essais réalisés avec des données fictives.
5. Avant diffusion, construire et signer les versions autonomes, valider la restauration et l’effacement sur chaque plateforme, puis consigner versions, appareils, résultats et anomalies dans VALIDATION.md. Ne jamais déposer de données de journal, de sauvegardes, de clés ou de captures personnelles sur GitHub.

## Publier une version

Le workflow [Version à distribuer](../.github/workflows/release.yml) compile l’APK et l’IPA, puis crée une Release **en brouillon**. Il se lance avec « Run workflow » une fois présent sur main. Hors de main, une modification du fichier du workflow le déclenche aussi.

1. Augmenter `version` dans `app.config.ts`. Le numéro de build vient du numéro d’exécution du workflow et croît tout seul. Le workflow refuse de remplacer une version déjà publiée.
2. Lancer le workflow, installer les deux fichiers sur de vrais téléphones par-dessus la version précédente, vérifier que le journal est conservé et consigner le résultat dans VALIDATION.md.
3. Publier le brouillon depuis GitHub.

**Clé Android.** L’APK est signé avec les secrets `LUNEA_KEYSTORE_BASE64` et `LUNEA_KEYSTORE_PASSWORD` (alias `lunea`). GitHub ne permet pas de les relire : conserver une copie de la clé et du mot de passe hors du dépôt. Sans elle, aucune mise à jour des installations existantes n’est possible. L’empreinte publique attendue est vérifiée par le workflow.

**iPhone.** `LUNEA_IOS_SIDELOAD=1` retire l’extension du widget et l’App Group ; `EXPO_PUBLIC_LUNEA_WIDGET=0` masque le réglage. L’IPA n’est pas signé : SideStore le signe avec le compte Apple de chaque personne. Pour TestFlight, ne définir aucune de ces deux variables. La signature change alors : prévoir un transfert par sauvegarde `.lunea`.

## APK autonome de test

Dans [Actions → APK Android de test](https://github.com/kaa-serpent/Lunea/actions/workflows/android-preview.yml), lancer « Run workflow » sur main. Seules les modifications du fichier du workflow déclenchent une compilation automatique. Le prébuild utilise `LUNEA_ANDROID_PREVIEW=1` et génère Lunea Test (`app.lunea.mobile.preview`). Le miroir Google de Maven Central évite les erreurs HTTP 429 rencontrées sur le runner.

Télécharger et extraire l’archive Lunea-Test-arm64 dans les sept jours. Comparer `Get-FileHash .\Lunea-Test-arm64.apk -Algorithm SHA256` au fichier .sha256 puis installer avec `adb install Lunea-Test-arm64.apk`. La clé éphémère change à chaque compilation. En cas de conflit, préserver les données de l’installation existante et utiliser un appareil de test libre. Ne jamais désinstaller le journal principal. Tester le démarrage sans Metro en mode avion, les rappels, les événements après relance et le widget avec et sans verrouillage.
