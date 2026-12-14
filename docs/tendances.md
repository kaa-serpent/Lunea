# Tendances et bilan mensuel

## Livré dans le code

- Dans le journal du jour, `DailyGuide.tsx` adapte le conseil aux données enregistrées. Il privilégie la douleur forte puis la fatigue. La phase estimée provient du cercle. Le mode sans règles masque ce bloc. Dans Tendances, sept fiches courtes restent consultables hors ligne.
- Dans Tendances, `personal.ts` cherche les symptômes présents au moins une fois dans les trois jours avant les règles. Sur les six derniers cycles terminés, il faut au moins trois cycles exploitables avec flux complet et trois saisies explicites du symptôme par cycle. Au moins deux tiers doivent montrer ce symptôme. Un zéro compte comme absence. La pause conserve le constat historique et supprime la projection. Le mode sans règles masque le constat. La date à observer correspond à trois jours avant la prochaine estimation. Cette règle descriptive ne diagnostique pas un syndrome prémenstruel.
- Pour chaque symptôme sélectionné, le filtre de période s’applique aux comparaisons du même jour avec le sommeil, le stress, l’énergie et le sport. Les groupes sont affichés dès trois observations appariées chacun. Leurs seuils servent au regroupement, sans portée clinique ni interprétation causale.
- Le bilan compare un des douze derniers mois civils terminés au mois précédent. Ce choix est indépendant du filtre 90/180 jours. Les cycles au flux complet sont rangés selon la date du début suivant. Les fractions affichent le nombre de jours positifs sur le nombre de jours documentés. Les symptômes peuvent être retirés. Le mode sans règles retire les lignes de flux et de durée.
- Le PDF du bilan reprend uniquement le tableau affiché, sans notes ni champs personnalisés. Le partage est désactivé sur les données fictives. Le générateur de rapport détaillé reste indépendant. Les deux utilisent `sharePdf.ts` qui demande le partage système et tente de supprimer le fichier temporaire, même après erreur.

## Reprise

1. Exécuter `npm test -- src/features/insights src/features/report` puis `npm run typecheck`.
2. Sur Android et iOS, vérifier les tailles de texte agrandies et le contraste. Tester la pause, le mode sans règles, le passage de décembre à janvier et l’actualisation après correction du journal.
3. Vérifier le partage PDF sur appareil avec des données fictives saisies dans une installation de test. Contrôler le contenu après retrait des symptômes, l’annulation du partage et la suppression du fichier temporaire. Ces contrôles natifs restent à réaliser.
4. Avant diffusion, faire relire les contenus de santé et les seuils descriptifs. La bibliothèque est une première collection courte. Elle ne contient pas encore de dossiers détaillés ni de bibliographie clinique.
