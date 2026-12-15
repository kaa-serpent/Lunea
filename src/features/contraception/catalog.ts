export const guide = 'https://questionsexualite.fr/choisir-sa-contraception/';
export const comparison = guide + 'ma-contraception-et-moi/tableau-comparatif-pour-vous-guider-dans-votre-choix-de-contraception';
export const missed = guide + 'ma-contraception-et-moi/que-faire-en-cas-d-oubli-de-pilule';
export const medicines = 'https://base-donnees-publique.medicaments.gouv.fr/';
export const reviewed = '14 décembre 2026';

export const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').trim();

const desogestrel = 'Fréquents • Maux de tête, nausées, acné, modifications de l’humeur, règles irrégulières ou absentes. Peu fréquents • Vomissements, fatigue.';
const leeloo = 'Très fréquents • Maux de tête, y compris migraines, et saignements entre les règles.';
const levonorgestrel = 'Parmi les effets les plus rapportés figurent les maux de tête, les migraines et les saignements entre les règles.';
const varno = 'Fréquents • Humeur dépressive, maux de tête, nausées, douleurs abdominales ou mammaires.';

function pill(name: string, cis: number, composition: string, effects: string, combined = true) {
  return { name, composition, effects, combined, url: medicines + 'medicament/' + cis + '/extrait' };
}

export const pills = [
  pill('Antigone', 64520387, 'Désogestrel 75 µg', desogestrel, false),
  pill('Cerazette', 61452187, 'Désogestrel 75 µg', desogestrel, false),
  pill('Désogestrel Biogaran', 66428489, 'Désogestrel 75 µg', desogestrel, false),
  pill('Optimizette', 67203730, 'Désogestrel 75 µg', desogestrel, false),
  pill('Slinda', 68971188, 'Drospirénone 4 mg', 'Fréquents • Maux de tête, nausées, douleurs abdominales, saignements irréguliers et prise de poids.', false),
  pill('Adépal', 60928936, 'Lévonorgestrel + éthinylestradiol · biphasique', levonorgestrel),
  pill('Jasmine', 64392076, 'Drospirénone 3 mg + éthinylestradiol 30 µg', 'Fréquents • Troubles menstruels, douleurs mammaires, maux de tête, humeur dépressive, migraines et nausées.'),
  pill('Leeloo', 66819566, 'Lévonorgestrel 100 µg + éthinylestradiol 20 µg', leeloo),
  pill('Leeloo Continu', 60397542, 'Lévonorgestrel 100 µg + éthinylestradiol 20 µg', leeloo),
  pill('Ludéal', 66595328, 'Lévonorgestrel 150 µg + éthinylestradiol 30 µg', levonorgestrel),
  pill('Minidril', 64558256, 'Lévonorgestrel 150 µg + éthinylestradiol 30 µg', levonorgestrel),
  pill('Trinordiol', 61848286, 'Lévonorgestrel + éthinylestradiol · triphasique', levonorgestrel),
  pill('Varnoline', 69480950, 'Désogestrel 150 µg + éthinylestradiol 30 µg', varno),
  pill('Varnoline Continu', 69797801, 'Désogestrel 150 µg + éthinylestradiol 30 µg', varno),
  pill('Yaz', 61727306, 'Drospirénone 3 mg + éthinylestradiol 20 µg', 'Fréquents • Sautes d’humeur, maux de tête, nausées, douleurs mammaires, règles irrégulières ou absentes.'),
];

export const families = ['Hormonale', 'Sans hormones', 'Définitive'] as const;
function method(name: string, family: typeof families[number], usual: number, perfect: number,
  rhythm: string, detail: string, price: string, slug: string, ist = false) {
  const page = slug === 'naturelles' ? 'que-sont-les-methodes-naturelles' : slug + '-comment-ca-marche';
  return { name, family, usual, perfect, rhythm, detail, price, ist,
    url: guide + 'tous-les-modes-de-contraception/' + page };
}
const diu = 'le-diu-dispositif-intra-uterin-sterilet';
const permanent = 'la-contraception-definitive';
const each = 'À chaque rapport';
export const methods = [
  method('Pilule progestative', 'Hormonale', 93, 99.7, 'Chaque jour', 'Un progestatif modifie la glaire cervicale et peut bloquer l’ovulation. Les règles peuvent devenir irrégulières ou disparaître. Une baisse du désir sexuel est possible chez certaines personnes, sans être systématique ; en parler au prescripteur permet d’essayer un autre progestatif.', '1,88 à 4 € par mois', 'la-pilule'),
  method('Pilule combinée', 'Hormonale', 93, 99.7, 'Chaque jour', 'Un œstrogène et un progestatif bloquent l’ovulation. Nausées et saignements possibles. Une baisse du désir ou de la lubrification est possible chez certaines personnes (surtout selon le progestatif et le dosage), sans être systématique. Ne changez pas de pilule seul·e : le risque de caillot varie selon le progestatif et nécessite une évaluation médicale.', '1 à 10 € par mois', 'la-pilule'),
  method('DIU au cuivre', 'Sans hormones', 99.2, 99.4, '4 à 10 ans selon le modèle', 'Le cuivre du stérilet agit sur les spermatozoïdes. Pose dans l’utérus par un professionnel. Les règles peuvent être plus abondantes ou douloureuses.', '25 €', diu),
  method('DIU hormonal', 'Hormonale', 99.8, 99.8, 'Plusieurs années selon le modèle', 'Ce stérilet libère un progestatif dans l’utérus. Après des saignements irréguliers, les règles peuvent diminuer ou disparaître.', '112 €', diu),
  method('Implant', 'Hormonale', 99.9, 99.9, 'Jusqu’à 3 ans', 'Petit bâtonnet placé sous la peau du bras par un professionnel. Il diffuse un progestatif. Les saignements peuvent être imprévisibles.', '101,58 €', 'l-implant'),
  method('Anneau vaginal', 'Hormonale', 93, 99.7, 'Cycle de 4 semaines', 'Anneau souple placé dans le vagin. Comme le patch, il associe deux hormones et présente un risque de caillot.', '15 € par mois', 'l-anneau-vaginal'),
  method('Patch', 'Hormonale', 91, 99.7, 'Hebdomadaire, 3 semaines sur 4', 'Adhésif qui diffuse deux hormones à travers la peau. Irritation locale possible et risque de caillot.', '15 € par mois', 'le-patch-contraceptif'),
  method('Progestatif injectable', 'Hormonale', 94, 99.7, 'Environ tous les 3 mois', 'Injection par un professionnel. Les règles peuvent changer et le retour de la fertilité peut prendre plusieurs mois.', '2,56 €', 'les-progestatifs-injectables'),
  method('Préservatif externe', 'Sans hormones', 85, 98, each, 'Se déroule sur le pénis. Réduit aussi le risque d’IST. Ne pas associer à un préservatif interne.', '0,58 €', 'le-preservatif-externe-ou-masculin', true),
  method('Préservatif interne', 'Sans hormones', 79, 95, each, 'Gaine placée dans le vagin. Réduit aussi le risque d’IST. Ne pas associer à un préservatif externe.', '2,76 €', 'le-preservatif-interne-ou-feminin', true),
  method('Diaphragme', 'Sans hormones', 88, 94, each, 'Coupelle couvrant le col de l’utérus, à utiliser avec un spermicide. Un apprentissage de la pose est nécessaire.', '61 €', 'le-diaphragme'),
  method('Cape cervicale', 'Sans hormones', 84, 91, each, 'Dôme placé sur le col avec un spermicide. Efficacité variable, notamment après un accouchement.', '61 €', 'la-cape-cervicale'),
  method('Spermicides', 'Sans hormones', 71, 82, each, 'Produits vaginaux qui neutralisent les spermatozoïdes. Peu efficaces seuls et parfois irritants.', '20 €', 'les-spermicides'),
  method('Symptothermie', 'Sans hormones', 98, 99.6, 'Observation quotidienne', 'Associe plusieurs signes dont la température et la glaire cervicale. Nécessite une formation. Les prévisions de Lunea ne permettent pas cette pratique contraceptive.', 'Formation variable', 'naturelles'),
  method('Retrait', 'Sans hormones', 78, 96, each, 'Retrait avant l’éjaculation. Un risque de grossesse existe même sans éjaculation dans le vagin.', 'Gratuit', 'naturelles'),
  method('Vasectomie', 'Définitive', 99.8, 99.9, 'Intervention unique', 'Interrompt le passage des spermatozoïdes. Conserver une autre contraception jusqu’à confirmation de l’efficacité par spermogramme.', '65 €', permanent),
  method('Stérilisation tubaire', 'Définitive', 99.5, 99.5, 'Intervention unique', 'Les trompes sont bloquées ou retirées par chirurgie. Cette décision est conçue comme irréversible.', '196 €', permanent),
];
