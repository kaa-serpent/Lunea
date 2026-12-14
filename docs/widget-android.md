# Widget Android

Le raccourci **Lunea** affiche le cercle statique de l’application et ouvre le Journal. Le système peut conserver une image du widget sur le lanceur. Il ne reçoit donc aucune date, note, prédiction ni information de santé. Le clic est un intent explicite immuable vers MainActivity avec l’URL fixe `lunea://journal`. Le verrouillage normal de l’application reste actif.

## Génération et recette

1. Vérifier `npm.cmd test -- plugins/android-widget.test.js`. Le test exécute deux fois le plugin Expo dans un dossier temporaire et vérifie que le receiver privé reste unique.
2. Sur un environnement de compilation Android, lancer `npm.cmd run prebuild -- --platform android`, puis `npm.cmd run android`. Une nouvelle version native est indispensable. Metro seul ne peut pas ajouter le provider.
3. Depuis le lanceur Android, ajouter **Lunea** dans la liste des widgets. Vérifier le cercle sur fond clair et sombre, la lecture TalkBack et l’ouverture du Journal à froid puis depuis Calendrier avec un brouillon en cours.
4. Répéter avec le verrouillage actif et après effacement des données. Le widget doit rester identique et ne jamais contourner la demande de déverrouillage.

## Reprise

Le plugin `plugins/with-android-widget.cjs` produit le provider Java, les ressources et la déclaration Android. Modifier cette source, les fichiers de prébuild sont régénérés. Le comportement sur lanceur réel reste à valider. L’affichage du jour du cycle reste à concevoir avec consentement explicite, révocation, suppression immédiate des données dérivées et vérification des caches du lanceur. Aucun stockage du cycle n’a été ajouté au widget. Cette implémentation est propre à Android.
