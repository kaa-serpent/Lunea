# Calendrier et planification

## Disponible dans le code

Dans **Calendrier**, le signe ≈ désigne les jours où des règles sont possibles. Les couleurs de phase restent limitées au cycle en cours et au suivant. Une observation de flux prime toujours dans la grille. La rubrique **Mes 12 prochains mois** présente les fenêtres regroupées. Le simulateur est dans **Mes événements**. Sélectionner une date dans la grille puis ouvrir le simulateur. Utiliser une durée, saisir les dates ou choisir une seconde date dans la grille et toucher **Comme fin**. Fermer le formulaire abandonne les dates non enregistrées. Pour conserver un séjour, saisir un nom puis choisir **Enregistrer dans le calendrier**. Un losange repère les jours concernés. La suppression nécessite une confirmation.

Les événements sont disponibles même en pause ou sans règles. Ils sont stockés avec les réglages chiffrés, inclus dans la sauvegarde et fusionnés par nom et dates à la restauration. Ils ne modifient ni les observations de santé ni l’agenda du téléphone. Seules les dates dans l’horizon prévisionnel permettent de vérifier les chevauchements.

La rubrique **Variations de durée** compare les amplitudes des trois derniers cycles complets et des trois précédents quand ils existent. Elle reste consultable en pause. Le mode sans règles masque toute la rubrique de planification.

## Dès les premières règles saisies

Le cercle du Journal et des Analyses et la grille du Calendrier reprennent le même repère. Le symbole ≈ désigne alors une date de **début possible**, pas une durée de saignement. Le calendrier indique les dates encore à venir, aujourd’hui compris si le flux n’est pas renseigné. Une saisie explicite est prioritaire.

| Historique | Jour central du prochain début | Marge indicative |
| --- | --- | --- |
| Aucun flux, spotting seul, pause ou suivi sans règles | Aucun | — |
| Première série de flux léger, moyen ou abondant | Premier jour saisi + 28 jours | ± 7 jours |
| Un ou deux cycles terminés sans lacune | Dernier début + moyenne arrondie des durées observées entre deux débuts | ± 7 jours au minimum, élargie si la moitié de l’écart min–max arrondie au supérieur dépasse 7 jours |
| Historique terminé avec des flux manquants | Premier jour de la dernière série de flux + 28 jours | ± 7 jours, sans utiliser les intervalles incomplets |
| Au moins trois cycles terminés sans lacune | Dernier début + moyenne arrondie | Demi-écart min–max arrondi au supérieur, au minimum un jour |

Exemple : des règles du 1er au 5 mars donnent comme repère le 29 mars, du 22 mars au 5 avril inclus. Ajouter le 6 mars comme jour de flux ne décale pas cette estimation. Si les premières journées manquent, il faut les saisir pour corriger le point de départ. Un jour manquant entre deux flux peut scinder une série. Lunea ne transforme pas les blancs du journal en absences de flux.

Dans `src/features/insights/analysis.ts`, `earlyEstimate` reste distinct de `prediction`. Ce repère très approximatif ne crée aucune observation, ne change pas les statistiques et ne déclenche ni prévision d’ovulation, ni rappel prédictif, ni simulation de séjour. Il expire après la dernière date de la plage ou au-delà du 90e jour du cycle. Il ne se répète pas automatiquement. Les 28 jours et la marge d’une semaine sont des hypothèses de départ, sans probabilité clinique associée.

## Projections sur douze mois

- `src/features/calendar/planning.ts` reprend `analyzeCycles` et `completedPeriods` avec les observations allant jusqu’à aujourd’hui. Il faut trois cycles exploitables. Les projections annuelles disparaissent en cas de pause, de période estimée dépassée, de cycle en cours depuis au moins 90 jours, ou de flux manquant dans un cycle terminé ou avant aujourd’hui dans le cycle courant.
- Le premier début estimé correspond à celui du cercle. Les suivants sont espacés de la durée moyenne arrondie. La marge de départ est multipliée par la racine du rang du cycle, puis arrondie au jour supérieur. La fenêtre inclut la durée maximale des règles observées. Les fenêtres adjacentes ou qui se chevauchent fusionnent. L’horizon couvre aujourd’hui jusqu’à la veille du même jour l’année suivante, ou au 28 février pour un départ le 29 février.
- Cette marge est une heuristique de planification sans probabilité clinique associée. Une fenêtre vide ne garantit ni absence de règles ni absence de fertilité. Ne pas utiliser pour la contraception.

## Validation et reprise

`npm.cmd test -- src/features/calendar/planning.test.ts src/features/insights/analysis.test.ts src/features/reminders/plan.test.ts` couvre les bornes, la pause, les lacunes, les années bissextiles, les dates futures et les règles en cours. Lancer aussi `npm.cmd run typecheck`.

À valider sur Android et iOS avec des données fictives dans le journal, car la démonstration de Tendances est isolée. Vérifier la lisibilité de ≈, la lecture vocale, les grandes polices, le clavier et le changement de mois entre les deux bornes du séjour. Tester la pause et le mode sans règles, puis une correction rétroactive du flux. Tester un événement enregistré, un doublon et une suppression après restauration.
