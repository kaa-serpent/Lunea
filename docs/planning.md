# Calendrier et planification

## Disponible dans le code

Dans **Calendrier**, le signe ≈ désigne les jours où des règles sont possibles. Les couleurs de phase restent limitées au cycle en cours et au suivant. Une observation de flux prime toujours dans la grille. La rubrique **Mes 12 prochains mois** présente les fenêtres regroupées et un simulateur de séjour. Sélectionner une date dans la grille puis ouvrir le simulateur. Utiliser une durée, saisir les dates ou choisir une seconde date dans la grille et toucher **Comme fin**. La fermeture du simulateur efface ses deux dates. Aucun événement ne quitte l’appareil ni ne s’inscrit au journal.

La rubrique **Variations de durée** compare les amplitudes des trois derniers cycles complets et des trois précédents quand ils existent. Elle reste consultable en pause. Le mode sans règles masque toute la rubrique de planification.

## Calcul et limites

- `src/features/calendar/planning.ts` reprend `analyzeCycles` et `completedPeriods` avec les observations allant jusqu’à aujourd’hui. Il faut trois cycles exploitables. Les prévisions disparaissent en cas de pause, de période estimée dépassée, de cycle en cours depuis au moins 90 jours, ou de flux manquant dans un cycle terminé ou avant aujourd’hui dans le cycle courant.
- Le premier début estimé correspond à celui du cercle. Les suivants sont espacés de la durée moyenne arrondie. La marge de départ est multipliée par la racine du rang du cycle, puis arrondie au jour supérieur. La fenêtre inclut la durée maximale des règles observées. Les fenêtres adjacentes ou qui se chevauchent fusionnent. L’horizon couvre aujourd’hui jusqu’à la veille du même jour l’année suivante, ou au 28 février pour un départ le 29 février.
- Cette marge est une heuristique de planification sans probabilité clinique associée. Une fenêtre vide ne garantit ni absence de règles ni absence de fertilité. Ne pas utiliser pour la contraception.

## Validation et reprise

`npm.cmd test -- src/features/calendar/planning.test.ts` couvre les bornes, la pause, les lacunes, les années bissextiles, les dates futures et les règles en cours. Lancer aussi `npm.cmd run typecheck`.

À valider sur Android et iOS avec des données fictives dans le journal, car la démonstration de Tendances est isolée. Vérifier la lisibilité de ≈, la lecture vocale, les grandes polices, le clavier et le changement de mois entre les deux bornes du séjour. Tester la pause et le mode sans règles, puis une correction rétroactive du flux. Une éventuelle sauvegarde d’événements nécessiterait de définir le stockage chiffré, l’export et l’effacement. Le simulateur actuel est volontairement temporaire.
