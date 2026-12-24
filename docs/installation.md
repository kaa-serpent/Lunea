# Installer et mettre à jour Lunea

Les fichiers se téléchargent dans les [Releases GitHub](https://github.com/kaa-serpent/Lunea/releases), section « Assets » de la dernière version.

> [!IMPORTANT]
> Avant chaque mise à jour, exportez une sauvegarde `.lunea` et gardez votre phrase secrète. **Ne désinstallez jamais Lunea sans sauvegarde : la désinstallation peut effacer définitivement le journal.**

## Android

Il faut un téléphone ARM64, ce qui est le cas de la plupart des modèles récents.

1. Sur le téléphone, téléchargez `Lunea-android.apk`.
2. Ouvrez le fichier. Si Android le demande, autorisez votre navigateur à installer des applications.
3. Touchez **Installer**, puis ouvrez Lunea.

**Mettre à jour :** téléchargez le nouvel APK et ouvrez-le par-dessus l’application installée. Votre journal est conservé. L’application [Obtainium](https://github.com/ImranR98/Obtainium) peut surveiller `https://github.com/kaa-serpent/Lunea` et signaler les nouvelles versions.

**« Application non installée » ou conflit de signature :** une ancienne version de développement est présente. Exportez une sauvegarde, vérifiez que le fichier est enregistré hors de Lunea et que vous connaissez la phrase secrète. Ensuite seulement, désinstallez l’ancienne version, installez la nouvelle et restaurez la sauvegarde. « Lunea Test » est une application séparée et ne gêne pas l’installation.

Google étendra en 2027 la [vérification des développeurs](https://support.google.com/android-developer-console/answer/16561738) à tous les pays. L’installation pourra alors demander des étapes supplémentaires.

## iPhone

Apple ne permet pas l’installation directe d’un fichier. La méthode gratuite passe par [SideStore](https://docs.sidestore.io/docs/installation/prerequisites), un outil indépendant de Lunea et d’Apple.

Il faut un iPhone sous iOS 15.1 ou plus récent avec un code, un ordinateur **pour la première installation**, un câble, le Wi-Fi et un compte Apple gratuit. Un compte secondaire convient : il peut être différent de celui de l’iPhone.

### Première installation

1. Sur l’iPhone, installez **LocalDevVPN** depuis l’App Store et connectez-le.
2. Sur l’ordinateur, installez **iloader** depuis la [page des prérequis de SideStore](https://docs.sidestore.io/docs/installation/prerequisites).
3. Branchez l’iPhone, ouvrez iloader, connectez-vous avec le compte Apple et choisissez **Install SideStore (Stable)**.
4. Sur l’iPhone, dans **Réglages → Général → VPN et gestion de l’appareil**, faites confiance à votre compte Apple.
5. À partir d’iOS 16, activez le **Mode développeur** en bas de **Réglages → Confidentialité et sécurité**. L’iPhone redémarre.
6. Reconnectez LocalDevVPN, ouvrez SideStore et connectez-vous avec le même compte Apple. Dans **My Apps**, touchez le compteur de jours de SideStore pour terminer sa configuration.
7. Téléchargez `Lunea-iphone.ipa` sur l’iPhone. Dans **My Apps**, touchez **+** et choisissez ce fichier.

En cas de difficulté, suivez la [procédure officielle](https://docs.sidestore.io/docs/installation/install), qui fait référence.

### Tous les 7 jours

Un compte Apple gratuit [signe les applications pour 7 jours](https://developer.apple.com/support/compare-memberships/). Avant la fin du délai, connectez LocalDevVPN en Wi-Fi, ouvrez SideStore et touchez le compteur de jours de SideStore et de Lunea. Si le délai est dépassé, Lunea ne s’ouvre plus : **ne la supprimez pas**, renouvelez-la.

**Mettre à jour :** ouvrez le nouvel IPA dans SideStore avec le même compte Apple, sans supprimer Lunea.

**Limites :** trois applications au maximum avec un compte gratuit, SideStore comprise. Cette version n’inclut pas le widget.
