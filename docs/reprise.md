# Reprendre Lunea · 14 décembre 2026

## Périmètre

Application mobile gratuite, locale, sans compte ni abonnement. Les modes partenaire, grossesse et post-partum sont explicitement exclus. Les prévisions sont des repères indicatifs. Ne pas les utiliser comme contraception ou pour confirmer une ovulation. Les profils de suivi ne posent aucun diagnostic.

## Où reprendre

| Parcours | Disponible dans le code | Limite et prochaine vérification |
| --- | --- | --- |
| [Journal et santé](sante.md) | Notes chiffrées, 16 observations, six formulaires dont endométriose, SOPK, périménopause et fertilité. Douleurs par zone avec graphique dans Analyses. | La localisation est une liste de zones. Tester le clavier décimal, les conflits de champs importés et la restauration. Une silhouette tactile et une courbe de température restent à développer. |
| [Calendrier](planning.md) | Premier début très approximatif dès la saisie des règles, puis horizon de douze mois après trois cycles complets avec incertitude progressive, variations de durée et simulation de séjour ou d’événement. | Simulation temporaire. Pas d’accès à l’agenda du téléphone. Tester les périodes chevauchant deux années et les corrections rétroactives. |
| [Analyses et conseils](tendances.md) | Symptômes par phase, récurrences prémenstruelles, comparaisons sommeil, stress, sport et énergie, bilan du mois terminé et PDF, conseils et bibliothèque. | Bilan calculé à l’ouverture, sans envoi automatique. Les comparaisons sont descriptives. Faire relire les contenus de santé et les seuils avant diffusion. Tester le partage et l’effacement du PDF temporaire. |
| Plus → Réglages | Thèmes clair, prune, sombre et selon le téléphone. Mode sans règles, pause, mode discret et authentification. | Le mode discret masque au retour, le verrouillage protège l’accès. Contrôler le retour depuis un sélecteur de fichiers, les grands caractères, les contrastes et la barre système. |
| Rappels personnels | Préparation des protections, symptômes prémenstruels récurrents, contraception et traitement quotidiens, rendez-vous ponctuel. Texte générique. | Une heure par catégorie et un rendez-vous. La livraison dépend du système. Tester refus de permission, fuseaux horaires, reprise après redémarrage, pause, suppression et effacement complet. |
| [Widget Android](widget-android.md) et widget iOS | Raccourcis avec cercle vers le journal via `lunea://journal`. À chaud, conserve le brouillon. | Pas de jour du cycle en clair. Toute évolution dynamique requiert un choix explicite, une expiration et un effacement au verrouillage. À vérifier sur appareils. |

## Architecture et points de vigilance

- `App.tsx` combine la préférence de pause et le mode sans règles pour les écrans, tout en conservant la préférence de pause enregistrée. `src/ui.tsx` expose le thème React. Les rapports imprimés gardent un fond clair.
- `src/contracts/index.ts` conserve le schéma 1 avec des options facultatives. `src/storage/validation.ts` valide les données au chargement et à l’import. Les champs santé et la journée sont enregistrés dans la même transaction. Une absence de saisie reste distincte d’un zéro.
- `src/features/reminders/plan.ts` calcule les prochaines échéances. `index.ts` synchronise les notifications locales en série au chargement et après modification. La restauration garde les activations locales. Le prochain rappel prémenstruel exige une estimation et des récurrences documentées. Ne pas s’appuyer sur ces notifications comme seul moyen de suivre un traitement.
- `plugins/with-ios-widget.cjs` ajoute la cible `LuneaWidget` à Xcode. SwiftUI et WidgetKit sont dans `plugins/widget-ios`. Aucun accès du widget à la base. Vérifier la signature de `app.lunea.mobile.widget`, l’intégration dans l’app et les numéros de build en archive Release. Sous Windows, seul le projet généré a été testé, sans compilation Swift.

## Validation et prochaine session

1. Depuis un clone propre avec Node 24, exécuter `npm ci`, `npm run test:core` et `npm run check`. Le 14 décembre, TypeScript, 90 tests Vitest et les 9 contrôles du cœur passent.
2. Exécuter `npx expo export --platform all` pour contrôler les bundles. Un export Metro ne produit ni APK ni IPA.
3. Dans une copie de travail de test, lancer `npm run prebuild` puis `npm run android`, ou `npm run ios` sous macOS. Les dossiers natifs sont générés. Éviter de régénérer par-dessus des adaptations locales non sauvegardées. Expo Go ne fournit pas SQLCipher et libsodium.
4. Sur une installation de test, utiliser exclusivement des données fictives. Vérifier les cas des tableaux et les scénarios détaillés dans chaque fiche. Conserver la protection des captures. Les essais historiques de VALIDATION.md ne valident pas ces nouveaux écrans.
5. Avant diffusion, construire et signer les versions autonomes, valider la restauration et l’effacement sur chaque plateforme, puis consigner versions, appareils, résultats et anomalies dans VALIDATION.md. Ne jamais déposer de données de journal, de sauvegardes, de clés ou de captures personnelles sur GitHub.

