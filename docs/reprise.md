# Reprendre Lunea · 24 décembre 2026

## Périmètre

Application web installable, gratuite, locale, sans compte ni abonnement. Les modes partenaire, grossesse et post-partum sont explicitement exclus. Les prévisions sont des repères indicatifs. Ne pas les utiliser comme contraception ou pour confirmer une ovulation. Les profils de suivi ne posent aucun diagnostic.

## État du passage en PWA

Le travail se fait sur la branche `pwa`, selon [PLAN-PWA.md](../PLAN-PWA.md), qui tient l'avancement des lots. `main` contient encore l'application native. Rien n'est en ligne.

- **Intégrés :** tous les lots de développement, A à G.
- **Relecture indépendante :** faite, ses neuf remarques sont corrigées.
- **Ensuite :** préproduction, essais sur de vrais téléphones.

## Où reprendre

| Parcours | Disponible dans le code | Limite et prochaine vérification |
| --- | --- | --- |
| [Journal et santé](sante.md) | Notes chiffrées, 16 observations, six formulaires dont endométriose, SOPK, périménopause et fertilité. Douleurs par zone avec graphique dans Analyses. | Silhouette de face et de dos, liste accessible et courbe de température sur 14 jours avec observations LH et glaire. Tester le clavier décimal et la persistance après relance. |
| [Calendrier](planning.md) | Premier début très approximatif dès la saisie des règles, puis horizon de douze mois après trois cycles complets avec incertitude progressive, variations de durée et simulation de séjour ou d’événement. | Dates temporaires sauf enregistrement explicite dans le calendrier chiffré. Pas d’accès à l’agenda du téléphone. Tester les périodes chevauchant deux années et les corrections rétroactives. |
| [Analyses et conseils](tendances.md) | Symptômes par phase, récurrences prémenstruelles, comparaisons sommeil, stress, sport et énergie, bilan du mois terminé et PDF, conseils et bibliothèque. | Résumé mensuel automatique dans Analyses et rappel facultatif le premier du mois. Les comparaisons sont descriptives. Faire relire les contenus de santé et les seuils avant diffusion. Tester le partage et l’effacement du PDF temporaire. |
| Plus → Réglages | Thèmes clair, prune, sombre et comme l’appareil. Mode sans règles, pause, mode discret et phrase de verrouillage. | Le mode discret masque au retour, le verrouillage protège l’accès. Contrôler le retour depuis un sélecteur de fichiers, les grands caractères, les contrastes et la barre système. |
| Rappels personnels | Préparation des protections, symptômes prémenstruels récurrents, contraception, traitement, bilan mensuel et rendez-vous ponctuel. Texte générique. | Sept horaires personnalisés partagés entre contraception et traitement, avec jours de la semaine au choix. Les anciens rappels quotidiens peuvent être retirés séparément. Affichage à l’ouverture sur tous les appareils, export `.ics` pour le calendrier, notifications au mieux dans Chrome sur Android. Tester l’import dans les agendas et les notifications sur un vrai téléphone. |
| [Import depuis une autre application](../src/backup/README.md) | Plus → Sauvegarde. CSV de Drip ou colonnes courantes, `Daily Entries.csv` de Natural Cycles, `measurement.json` de Clue, JSON de Flo (jours de règles seulement). Même aperçu et même fusion que la restauration `.lunea`. | **Aucun format n’a été vérifié sur un export réel.** Voir la section « Imports ». Tester sur un téléphone avec des fichiers fictifs. |

## Architecture et points de vigilance

- `App.tsx` combine la préférence de pause et le mode sans règles pour les écrans, tout en conservant la préférence de pause enregistrée. `src/ui.tsx` expose le thème React. Les rapports imprimés gardent un fond clair.
- `src/contracts/index.ts` conserve le schéma 1 avec des options facultatives. `src/storage/validation.ts` valide les données au chargement et à l’import. Les champs santé et la journée sont enregistrés dans la même transaction. Une absence de saisie reste distincte d’un zéro.
- `src/features/reminders/plan.ts` calcule les prochaines échéances. La restauration garde les activations locales. Le prochain rappel prémenstruel exige une estimation et des récurrences documentées. Ne pas s’appuyer sur ces notifications comme seul moyen de suivre un traitement.
- **Stockage** : `src/storage/vault.ts` gère les états et le verrou, `database.ts` les transactions IndexedDB. Ne jamais attendre un calcul cryptographique dans une transaction : elle se fermerait. Une lecture qui échoue est retentée une fois, une écriture jamais.
- **Verrou et retour** : `src/features/privacy/useJournal.ts` suit l’état du coffre, `erased.ts` est le seul endroit qui efface ce qui est gardé hors du journal, et chaque écran ouvert déclare son retour avec `useBackStep` (`src/platform/back.ts`).
- **Brouillon** : `src/features/journal/keptDraft.ts` garde la saisie en cours, chiffrée avec la clé du journal, et la rend à l’ouverture suivante. Une seule fenêtre à la fois garde le sien. Tout changement de clé ou effacement le supprime.
- **Faire évoluer les données** : toute nouvelle valeur (thème, symptôme, type de rappel) doit augmenter `FORMAT` dans `src/storage/sealing.ts`. Une ancienne version refuse alors d’ouvrir le journal sans proposer de l’effacer.
- **Limite connue** : deux fenêtres qui modifient en même temps les événements du calendrier peuvent s’écraser. Les journées, elles, sont protégées.
- **Navigation privée** : WebKit n'y garde IndexedDB qu'en mémoire et peut perdre le journal en cours d'usage. Les essais utilisent donc un profil sur disque (`e2e/profile.ts`).
- **Service worker** : `scripts/build-pwa.mjs` calcule l'empreinte de chaque fichier. Un serveur ou un intermédiaire qui modifie un fichier empêche l'installation hors ligne.
- **WebKit de Linux** (CI) : `navigator.standalone` y est absent, et une page figée y survit à sa fermeture. Les essais en tiennent compte. Lancer aussi `npm run test:e2e` sur un Mac.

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
- Sur téléphone, tester le sélecteur de fichiers pour les types CSV et JSON, un fichier de plus de 5 Mio et l’aperçu avant application.

## Changer de téléphone

Plus → Sauvegardes crée le fichier `.lunea` chiffré dans un worker, puis le partage si le navigateur l'accepte, sinon le télécharge. À tester sur appareils réels : partage sur Android et iPhone, annulation, fichier reçu par messagerie puis restauration.

## Accessibilité

Tous les titres (`styles.title`, `styles.subtitle`) portent le rôle « titre ». Les onglets ont un libellé lu sans césure et leur texte plafonne à 130 % de la taille système. Les barres de zones douloureuses sont lues comme une seule ligne. Contrastes calculés (WCAG AA, texte normal ≥ 4,5) : ils passent pour les trois thèmes. À contrôler sur appareil avec TalkBack et VoiceOver, puis aux plus grandes tailles de texte.

## Petits mots doux

Dans Plus → Réglages et confidentialité, activer cette option indépendante, désactivée par défaut. Le mercredi et le dimanche à partir de 14 h, à l’ouverture de Lunea, le message privilégie l’inconfort émotionnel renseigné le jour même. Un zéro explicite invite à savourer un moment agréable. Sans saisie, la phase du cercle oriente le choix des mots si elle est disponible. Les modes discret et verrouillé utilisent toujours une phrase générale.

Le catalogue de `src/features/reminders/messages.ts` contient 77 messages répartis en sept groupes de onze. La rotation dépend de la date, sans stockage supplémentaire. Chaque groupe compte un nombre impair de variantes pour que les mercredis seuls ou les dimanches seuls parcourent aussi toute la liste.

## Validation et publication

1. Depuis un clone propre avec Node 24 : `npm ci`, `npm run test:core`, `npm run check`, `npm run build`, puis `npm run test:e2e`.
2. Un push sur `pwa` ou `main` lance ces contrôles et publie une image testée, étiquetée par son SHA, sur `ghcr.io/kaa-serpent/lunea`. **Rien n'est déployé automatiquement.**
3. Suivre [deploy/README.md](../deploy/README.md) pour la préproduction, puis la production. Chaque mise en production demande un accord explicite citant la VM, le domaine et le SHA.
4. Essayer sur de vrais téléphones avec des données fictives et consigner modèles, versions et résultats dans [VALIDATION.md](../VALIDATION.md).

Le stockage est lié à l'adresse exacte du site. En changer obligerait chaque personne à exporter puis restaurer son journal.

Ne jamais déposer de journal, de sauvegarde, de clé ou de capture personnelle dans le dépôt, qui est public.
