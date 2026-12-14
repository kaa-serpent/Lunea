# Journal santé et habitudes

## Utilisation

Dans **Journal → Santé et habitudes**, ouvrir un thème, renseigner les observations souhaitées puis enregistrer la journée. On peut passer d’un thème à l’autre avant d’enregistrer. Les champs communs décrivent la même observation. Choisir un thème ne consigne aucun diagnostic.

| Thème | Observations disponibles |
| --- | --- |
| Quotidien | Sommeil en heures, énergie, stress et activité physique en minutes |
| Douleurs et traitements | Plusieurs zones douloureuses, impact sur les activités, traitement et effet ressenti |
| Endométriose | Zones, inconfort digestif et urinaire, impact, traitement |
| SOPK | Acné, évolution des cheveux ou de la pilosité, énergie, impact, traitement |
| Périménopause | Bouffées de chaleur, sueurs nocturnes, sommeil, impact, traitement |
| Fertilité | Température basale en °C, glaire cervicale, résultat du test LH |

L’intensité de la douleur reste dans **Votre ressenti**. L’option **Sans règles** dans les réglages masque le cercle et le guide du journal et replie la saisie du flux. Ouvrir **Flux et spotting** permet toujours de noter un saignement. Les observations passées restent accessibles.

Dans **Douleurs et traitements** ou **Endométriose**, choisir la vue de face ou de dos et toucher les zones douloureuses sur la silhouette. De face, le côté droit du corps apparaît à gauche de l’écran. Chaque cible de 48 points expose un libellé et un état coché. La liste de boutons reste disponible et permet aussi le choix « Autre ». Les deux vues et la liste modifient la même sélection.

Dans **Analyses → Signes de fertilité**, la courbe de température et les relevés de glaire cervicale et de tests LH apparaissent dès la première observation valide enregistrée. Sélectionner une ligne pour repérer la date sur la courbe. Les flèches parcourent des périodes de 14 jours à partir d’aujourd’hui en ignorant les périodes vides. Les relevés restent visibles quand les prévisions sont suspendues ou le mode sans règles est actif. Les jours sans température interrompent la courbe. Les tests « Non réalisé » et les mentions « Absente » pour la glaire sont des réponses explicites.

Les observations relatives à la fertilité ne confirment pas une ovulation. Ne pas les utiliser comme moyen de contraception.

## Implémentation

- `src/features/journal/health.ts` regroupe le catalogue des 16 mesures et les six thèmes. Les identifiants sont stables et préfixés par `lunea.`. Préserver les libellés, identifiants, types et unités des définitions enregistrées. Toute modification demande un plan de compatibilité des sauvegardes.
- `HealthPanel.tsx` gère les contrôles de saisie. `JournalScreen.tsx` conserve le brouillon, confirme les changements de date et enregistre la journée.
- `PainMap.tsx` utilise les composants natifs de React Native, sans ressource externe. `fertility.ts` regroupe les relevés compatibles et écarte les dates futures. `FertilityChart.tsx` affiche les séries et les valeurs accessibles sans établir de pronostic.
- Les champs sont définis lors de la première sauvegarde d’une valeur. `JournalRepository.saveEntry(entry, newFields)` écrit les nouvelles définitions et la journée dans la même transaction chiffrée, avec une seule révision. Une erreur laisse l’état précédent intact. Le format de sauvegarde reste en version 1. Les champs personnels existants ne sont pas renommés ni rapprochés par leur seul libellé.
- `lunea.sleep` accepte 0 à 24 heures décimales, `lunea.sport` 0 à 1440 minutes et `lunea.temperature` 30 à 45 °C. Ces bornes de saisie ne constituent pas des seuils médicaux. Les nombres acceptent une virgule ou un point. Une mesure non renseignée est absente. La valeur zéro est explicite. Les échelles, dont `lunea.stress`, `lunea.energy` et `lunea.impact`, vont de 0 à 3.
- Les champs importés dont la définition ne correspond pas au catalogue restent des champs ordinaires. Les traitements et la localisation restent du texte. Le rapport PDF existant ne doit pas intégrer ces nouvelles données sensibles sans sélection explicite.

## Contrôle et reprise

`npm test -- src/features/journal src/storage/database.test.ts src/storage/storage.test.ts` vérifie la saisie, la compatibilité des sauvegardes, le retour à l’état précédent en cas d’échec et le calcul des courbes. Les 14 tests du journal incluent les changements d’année, les jours inconnus, les séries interrompues et les définitions de champs incompatibles.

Restent à vérifier sur Android et iOS avec des données fictives.

1. Entrer 36,65 °C, un test LH, deux zones et un stress nul. Changer de thème puis enregistrer et rouvrir la journée.
2. Saisir une durée de sommeil supérieure à 24 heures. Vérifier le refus et la conservation du brouillon. Corriger, effacer une observation et sauvegarder.
3. Activer le mode sans règles après une saisie de flux. Vérifier que la donnée reste accessible et que les prévisions sont suspendues. Désactiver le mode.
4. Exporter une sauvegarde chiffrée puis la restaurer sur une installation de test distincte. Vérifier les observations, les valeurs nulles et les champs personnels existants.
5. Vérifier les libellés avec VoiceOver et TalkBack, le clavier décimal français et la grande taille de texte.

6. Toucher « Bassin droit » sur la silhouette puis « Bas du dos » au verso. Vérifier la liste, retirer une zone via son libellé et contrôler la persistance après relance.
7. Ajouter deux températures séparées par une journée avec un test LH seul. Vérifier la rupture de courbe, la sélection de chaque date, la navigation et la lisibilité dans les trois thèmes.

Les thèmes de suivi sont des formulaires à la demande. Le dernier thème sélectionné reste en mémoire pendant la session du journal.
