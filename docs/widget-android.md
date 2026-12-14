# Widgets Android et iOS

Le widget ouvre le Journal par `lunea://journal`. Son affichage initial est un cercle sans information personnelle. Le consentement à afficher le jour du cycle se donne dans les réglages de l’appareil concerné. Sur un téléphone partagé, toute personne qui voit le lanceur peut alors lire ce jour. La révocation, l’activation du verrouillage, du mode discret ou du suivi sans règles, et l’effacement du journal rétablissent le raccourci privé.

## Données et limites

- `src/features/widget/model.ts` calcule le jour depuis le dernier début de règles, jusqu’à J90. La progression du cercle nécessite une prévision complète disponible. Elle disparaît si les prévisions sont en pause, si les données manquent ou si la durée estimée est dépassée. Le jour observé reste affichable en pause. Le cercle de progression ne représente pas des phases biologiques.
- À chaque chargement, retour au premier plan ou mise à jour des données, Lunea transmet au pont le jour, une durée estimée ou zéro, et le prochain minuit local. Au changement de jour, le widget revient à son état privé jusqu’à la prochaine synchronisation. Les données du journal et les clés ne quittent jamais l’application.
- **Android** utilise un `RemoteViews` et une alarme inexacte pour le retour au raccourci privé. Aucun jour de cycle ne figure dans les préférences ni dans l’alarme. Après ajout d’un widget ou redémarrage, rouvrir l’application pour synchroniser.
- **iOS** utilise un seul fichier `Library/Caches/lunea-day.json` dans le groupe partagé `group.app.lunea.mobile.widget`, protégé par `completeFileProtection` et exclu des sauvegardes. WidgetKit ignore les données expirées, fournit une entrée neutre à minuit et peut masquer le contenu sensible. Le pont supprime le fichier à la révocation ou à la prochaine synchronisation. L’expiration visuelle ne garantit pas la suppression physique à minuit.
- Les mises à jour de WidgetKit, les alarmes Android et les caches des lanceurs restent sous le contrôle du système. Ils peuvent retarder le masquage, notamment en veille. Retirer le widget du lanceur pour une disparition visuelle immédiate. En cas d’erreur de synchronisation, vérifier les droits et la version native avant de le réinstaller.

## Génération et recette

1. Vérifier `npm.cmd test -- plugins src/features/widget` et `npm.cmd run typecheck`. Les tests exécutent les plugins deux fois dans des répertoires isolés. Les tests de modèle couvrent le consentement, les modes privés, la pause, les jours expirés, les entrées futures, les suppressions et le prochain minuit.
2. Sur Android, lancer `npm.cmd run prebuild -- --platform android`, puis `npm.cmd run android`. Le plugin `plugins/with-android-widget.cjs` enregistre le pont Kotlin et génère le provider Java. Metro seul ne suffit pas.
3. Sur macOS, déclarer l’App Group `group.app.lunea.mobile.widget` pour les identifiants `app.lunea.mobile` et `app.lunea.mobile.widget`. Régénérer les profils, lancer le prébuild iOS et vérifier la signature des deux cibles dans Xcode. Le module Expo local se trouve dans `modules/lunea-widget/apple`. Vérifier sa détection avec `npx expo-modules-autolinking resolve --platform apple`.
4. Sur téléphone, tester l’ajout de deux widgets, l’ouverture à froid et à chaud, les lecteurs d’écran, les grandes polices et un brouillon en cours. Activer le consentement, corriger une date et tester la pause. Vérifier le retour à l’état privé à minuit, après changement de mode, révocation, restauration et effacement. Contrôler aussi les aperçus du sélecteur de widgets.

## Reprise

La génération isolée des deux projets et la détection du module local iOS ont été vérifiées sous Windows. Les tests natifs sur appareil, les délais de masquage et l’archive signée iOS restent à valider.
