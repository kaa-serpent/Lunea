# Refonte visuelle mobile — 13 décembre 2026

La recherche Google et les références officielles consultées sont consignées dans [design-research.md](design-research.md). Les visuels marketing de Clue, Flo et Apple Santé ont été observés ; leurs applications complètes n'ont pas été testées.

## Changements réalisés

- Palette ivoire, rose profond et sauge ; surfaces, champs et choix partagés. Les sélections sont aussi indiquées par une coche et un état accessible.
- Navigation fixe en bas : Journal, Calendrier, Analyses, Plus. Sauvegardes, rapport et réglages restent accessibles dans Plus.
- Journal : résumé daté, navigation entre journées, flux et spotting séparés, rubriques repliables, notes visibles et enregistrement fixe au-dessus de la navigation. Les brouillons restent montés pendant la consultation des autres onglets. Changer de date ou ouvrir un outil susceptible de remplacer le brouillon exige de confirmer son abandon. Les changements externes rechargent le journal pour ne pas réintroduire un brouillon après effacement ou restauration.
- Calendrier mensuel commençant le lundi, détail du jour sélectionné et action de saisie dédiée. Navigation bornée entre les années 0001 et 9999.
- Analyses : résumé, comparaison des durées avec valeurs explicites et répartition de la douleur parmi les seules observations renseignées. Aucune courbe n'invente une continuité entre des jours manquants. Estimations et spotting sont séparés.
- Rapport et réglages harmonisés avec les composants communs.

Le calcul des cycles, les critères de prévision, le stockage chiffré et le masque de confidentialité restent inchangés. Aucune dépendance ajoutée.

## Vérification

- `npm run check` : TypeScript et 53 tests Vitest réussis. Ces tests vérifient le socle métier et le stockage, pas le rendu tactile.
- Export de production Expo Android et iOS : bundles Hermes générés dans `.build/design-export`. Ce contrôle ne produit pas d'APK ni d'archive iOS installable.
- Première passe sans appareil connecté ; contrôles sur Galaxy S21 décrits ci-dessous. TalkBack/VoiceOver et les grands caractères restent à vérifier.
- La grille conserve sept colonnes fluides : leur largeur est inférieure à 48 points sur les petits écrans. Les jours mesurent au moins 52 points en hauteur ; le bouton principal du détail est pleine largeur. Une validation physique doit vérifier la précision au pouce.

## Contrôle sur Galaxy S21 connecté

- Android 15, écran 1080 × 2400, densité 480 dpi (360 points de largeur), taille de texte système 1,0. Le client de développement installé charge le bundle courant via Metro et USB ; aucun APK autonome n'est installé par cette vérification.
- Parcours vérifiés avec ADB et la hiérarchie native d'accessibilité : journal, calendrier mensuel, sélection du 14 décembre puis ouverture de la même date dans le journal, analyses en état vide et filtres de période.
- Commandes de date compactées en une rangée. Les flèches ont des libellés accessibles explicites. Le titre de date ouvre la saisie manuelle.
- Colonnes de calendrier alignées en donnant aux cases vides la même bordure invisible qu'aux jours. Les cases mesurées font 48 × 52 points sur cet appareil.
- Le clavier Samsung masquait initialement le pied du journal. L'évitement du clavier utilise désormais un retrait interne et la position mesurée du formulaire, avec l'inset supérieur Android. Clavier ouvert : champ Notes entre y=843 et 1143 pixels, bouton Enregistrer entre y=1182 et 1338, clavier tactile à partir de y=1374. Clavier fermé et après changement d'onglet : bouton entre y=1845 et 2001, navigation à partir de y=2064, sans recouvrement.
- Brouillon fictif `Test-interface` saisi sans enregistrement : conservé après aller-retour Analyses → Journal. Confirmation interne de changement de date testée puis annulée. Confirmation Calendrier → Journal testée puis abandon explicite du brouillon de test. Aucune observation n'a été enregistrée ni supprimée.
- La protection de capture fonctionne : les images ADB sont noires dans la zone privée. Elle n'a pas été désactivée. Ces contrôles vérifient les interactions, libellés et positions natives ; ils ne constituent pas une inspection visuelle des couleurs ou un essai humain du confort au pouce. Les graphiques remplis n'ont pas été vérifiés sur cet appareil, dont le journal est vide.
