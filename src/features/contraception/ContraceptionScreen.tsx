import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, Choice, Icon, useTheme } from '../../ui';
import { comparison, discouraged, featured, irreversible, filters, findMethods, guide, medicines, methods, missed, normalize, partnerFilter, pills, research, researchReviewed, reviewed } from './catalog';
import type { Method } from './catalog';
import { NewsPanel } from './NewsPanel';
import { Source } from './Source';

const sections = ['Méthodes', 'Pilules', 'Urgence'] as const;
const ameli = 'https://www.ameli.fr/assure/remboursements/rembourse/contraception-ivg/contraception';

export function ContraceptionScreen() {
  const { styles, colors } = useTheme();
  const [section, select] = useState<typeof sections[number]>('Méthodes');
  return <View style={{ flex: 1 }}>
    <View style={[styles.row, { paddingHorizontal: 20, paddingVertical: 8 }]}>
      {sections.map(name => <Choice key={name} title={name} selected={section === name} onPress={() => select(name)} />)}
    </View>
    <ScrollView key={section} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {section === 'Méthodes' ? <Methods /> : section === 'Pilules' ? <Pills /> : <Emergency />}
      <Card>
        <Text style={styles.eyebrow}>FRANCE · {reviewed.toUpperCase()}</Text>
        <Text style={styles.muted}>Ces repères ne remplacent pas une consultation. Pour vérifier les contre-indications, les interactions et le retour de la fertilité, parlez de votre situation à un médecin, une sage-femme ou un pharmacien.</Text>
        <Source label="Prise en charge et remboursement · Ameli" url={ameli} />
        <Text style={[styles.muted, { color: colors.green }]}>Les fiches sont accessibles hors ligne. Les liens externes nécessitent Internet.</Text>
      </Card>
    </ScrollView>
  </View>;
}

function Filter({ placeholder, value, change }: { placeholder: string; value: string; change: (s: string) => void }) {
  const { styles, colors } = useTheme();
  return <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 0 }]}>
    <Icon name="search-outline" size={20} color={colors.muted} />
    <TextInput autoCorrect={false} autoCapitalize="none" accessibilityLabel={placeholder} placeholder={placeholder}
      placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 48, color: colors.ink, fontSize: 16 }}
      value={value} onChangeText={change} />
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={12} onPress={() => change('')}>
      <Icon name="close-circle" size={22} color={colors.muted} />
    </Pressable>}
  </View>;
}

/** Panneau routier français « impasse » : méthode sans retour en arrière possible. */
function DeadEnd() {
  return <View accessible accessibilityRole="image" accessibilityLabel="Sans retour en arrière possible"
    style={{ width: 20, height: 20, borderRadius: 4, backgroundColor: '#1D4F9C', alignItems: 'center', paddingVertical: 3 }}>
    <View style={{ width: 12, height: 4, backgroundColor: '#D7262E', borderRadius: 1 }} />
    <View style={{ width: 4, flex: 1, backgroundColor: '#FFFFFF' }} />
  </View>;
}

function Entry({ name, summary, children, sign }: { name: string; summary: string; children: React.ReactNode; sign?: boolean }) {
  const { styles, colors } = useTheme();
  const [open, toggle] = useState(false);
  return <Card>
    <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => toggle(!open)}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 48 }}>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {sign && <DeadEnd />}
          <Text accessibilityRole="header" style={[styles.subtitle, { flexShrink: 1 }]}>{name}</Text>
        </View>
        <Text style={styles.muted}>{summary}</Text>
      </View>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.accent} />
    </Pressable>
    {open && children}
  </Card>;
}

const rate = (m: Method) => [m.usual, m.perfect].map(n => String(n).replace('.', ',') + ' %').join(' / ');

function Methods() {
  const { styles, colors } = useTheme();
  const [query, search] = useState('');
  const [filter, setFilter] = useState<typeof filters[number]>('Toutes');
  const [selected, select] = useState<Method[]>([]);
  const results = findMethods(query, filter);
  return <>
    <Shared show={() => { search(''); setFilter(partnerFilter); }} active={filter === partnerFilter} />
    <Text accessibilityRole="header" style={styles.title}>Comparer les méthodes</Text>
    <Filter placeholder="Implant, stérilet, pilule…" value={query} change={search} />
    <View style={styles.row}>
      {filters.map(f => <Choice key={f} title={f} selected={filter === f} onPress={() => setFilter(f)} />)}
    </View>
    <View style={{ backgroundColor: colors.greenSoft, padding: 16, gap: 10, borderRadius: 18 }}>
      <Text style={[styles.label, { color: colors.green }]}>Efficacité sur un an · courante / théorique</Text>
      <Text style={styles.text}>Le premier chiffre tient compte des oublis et erreurs. Le second suppose une utilisation parfaite. Seuls les préservatifs réduisent aussi le risque d’IST.</Text>
      <Text style={styles.muted}>Prix indicatifs avant remboursement. Choisissez jusqu’à trois méthodes.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <DeadEnd />
        <Text style={[styles.muted, { flex: 1 }]}>Impasse : méthode définitive, sans retour en arrière possible.</Text>
      </View>
      {selected.map(m => <View key={m.name}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {irreversible(m) && <DeadEnd />}
          <Text style={[styles.label, { flexShrink: 1 }]}>{m.name} · {rate(m)}</Text>
        </View>
        <Text style={styles.text}>{m.family} · {m.rhythm} · {m.price}</Text>
        <Text style={styles.muted}>{m.ist ? 'Réduction du risque d’IST' : 'Aucune protection contre les IST'}</Text>
      </View>)}
      {!!selected.length && <Button title="Effacer la sélection" variant="secondary" onPress={() => select([])} />}
    </View>
    <Source label="Tableau de référence · Santé publique France" url={comparison} />
    {!results.length && <Text style={styles.muted}>Aucune méthode pour ces critères.</Text>}
    {results.map(m => {
      const included = selected.includes(m);
      return <View key={m.name} style={{ gap: 10 }}>
        <Entry name={m.name} sign={irreversible(m)} summary={(featured(m) ? 'Masculine · ' : discouraged(m) ? 'Déconseillé · ' : '') + m.rhythm + ' · ' + rate(m)}>
          {featured(m) && <Text style={[styles.label, { color: colors.green }]}>Portée par le partenaire, sans effet sur votre corps</Text>}
          {irreversible(m) && <Text style={styles.label}>Sans retour en arrière possible : à envisager seulement en étant certain·e de ne plus vouloir d’enfant.</Text>}
          <Text style={styles.text}>{m.detail}</Text>
          <Text style={styles.label}>{m.family} · {m.price}</Text>
          <Source label="Fiche de Santé publique France" url={m.url} />
        </Entry>
        <Choice title={included ? 'Retirer de la comparaison' : 'Comparer · ' + selected.length + '/3'} selected={included}
          disabled={!included && selected.length >= 3}
          onPress={() => select(included ? selected.filter(other => other !== m) : [...selected, m])} />
      </View>;
    })}
    <Text style={styles.muted}>La rubrique Pilules consulte automatiquement les flux de l’ANSM à son ouverture si vous êtes en ligne. Le serveur de Lunea les relaie, l’ANSM ne voit donc pas votre adresse IP. Aucune recherche ni donnée du journal n’est envoyée. Un lien externe vous connecte directement au site concerné.</Text>
  </>;
}

function Shared({ show, active }: { show: () => void; active: boolean }) {
  const { styles, colors } = useTheme();
  return <>
    <Card>
      <Text style={[styles.eyebrow, { color: colors.green }]}>CONTRACEPTION PARTAGÉE</Text>
      <Text accessibilityRole="header" style={styles.title}>Et si votre partenaire s’en chargeait ?</Text>
      <Text style={styles.text}>La contraception ne repose pas forcément sur vous. Le préservatif externe est porté par le partenaire : pas d’hormones, rien à poser dans votre corps et aucun effet sur vos règles.</Text>
      {methods.filter(featured).map(m => <View key={m.name} style={{ gap: 2 }}>
        <Text style={styles.label}>{m.name} · {rate(m)}</Text>
        <Text style={styles.muted}>{m.ist ? 'Protège aussi des IST · ' : ''}{m.rhythm}</Text>
      </View>)}
      <Text style={styles.text}>Il peut aussi compléter n’importe quelle autre méthode, par exemple en cas d’oubli de pilule.</Text>
      <View style={{ backgroundColor: colors.accentSoft, padding: 14, gap: 6, borderRadius: 14 }}>
        <Text style={[styles.label, { color: colors.danger }]}>Le retrait, on oublie</Text>
        <Text style={styles.text}>Ce n’est pas Lucky Luke : personne ne se retire plus vite que son ombre. Du liquide contenant des spermatozoïdes peut s’écouler bien avant l’éjaculation, et environ 1 couple sur 5 connaît une grossesse dans l’année.</Text>
      </View>
      {!active && <Button title="Voir la contraception masculine" variant="secondary" onPress={show} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <DeadEnd />
        <Text style={[styles.muted, { flex: 1 }]}>La vasectomie, solution définitive, figure aussi dans la liste.</Text>
      </View>
    </Card>
    <Text accessibilityRole="header" style={styles.subtitle}>Bientôt pour les hommes ?</Text>
    <Text style={styles.text}>Ces méthodes masculines ne sont pas autorisées en Europe ou y restent confidentielles. Les essais rapportent peu d’effets secondaires, mais sur un nombre limité de volontaires.</Text>
    {research.map(r => <Entry key={r.name} name={r.name} summary={r.summary}>
      <Text style={styles.text}>{r.how}</Text>
      <Text style={styles.label}>Effets rapportés</Text>
      <Text style={styles.text}>{r.effects}</Text>
      <Text style={styles.label}>Où en est-on ?</Text>
      <Text style={styles.text}>{r.status}</Text>
      <Source label={r.source} url={r.url} />
    </Entry>)}
    <Text style={styles.muted}>Point fait le {researchReviewed}. En attendant, parlez-en à un médecin ou en centre de santé sexuelle : certaines consultations de contraception masculine existent déjà.</Text>
  </>;
}

function Pills() {
  const { styles, colors } = useTheme();
  const [query, search] = useState('');
  const results = pills.filter(p => normalize([p.name, p.composition, p.combined ? 'combinée' : 'progestative'].join(' ')).includes(normalize(query)));
  return <>
    <Text accessibilityRole="header" style={styles.title}>Trouver une pilule</Text>
    <Filter placeholder="Nom, substance ou famille" value={query} change={search} />
    <Text style={styles.muted}>Sélection de {pills.length} pilules quotidiennes. Les effets cités sont des exemples. Vérifiez le nom complet et la notice de votre boîte avant toute prise ou en cas d’oubli.</Text>
    <Source label="En cas d’oubli · Santé publique France" url={missed} />
    <NewsPanel />
    {results.map(p => <Entry key={p.name} name={p.name} summary={(p.combined ? 'Combinée' : 'Progestative') + ' · ' + p.composition}>
      <Text style={styles.label}>Effets indésirables possibles</Text>
      <Text style={styles.text}>{p.effects}</Text>
      <Text style={styles.muted}>Très fréquent ≥ 10 % · fréquent de 1 à moins de 10 % · peu fréquent de 0,1 à moins de 1 %.</Text>
      {p.combined && <Text style={styles.text}>Les contraceptifs combinés augmentent le risque de caillot sanguin. Signalez notamment toute migraine avec aura ou tout antécédent de thrombose au prescripteur.</Text>}
      <Text style={[styles.text, { color: colors.danger }]}>Douleur thoracique, essoufflement soudain ou jambe gonflée et douloureuse d’un seul côté ? Appelez le 15 ou le 112.</Text>
      <Text style={styles.muted}>Consultez les rubriques 2 à 4 de la notice pour les interactions, la prise, les oublis et les effets indésirables.</Text>
      <Source label={'Fiche et notice officielle · ' + p.name} url={p.url} />
    </Entry>)}
    {!results.length && <Text style={styles.muted}>Cette recherche ne donne aucun résultat dans la sélection locale.</Text>}
    <Source label="Toutes les spécialités · Base publique des médicaments" url={medicines} />
  </>;
}

function Emergency() {
  const { styles } = useTheme();
  const url = guide + 'la-contraception-d-urgence/contraception-d-urgence-';
  return <>
    <Text accessibilityRole="header" style={styles.title}>Après un rapport à risque</Text>
    <Text style={styles.text}>Demandez conseil dès maintenant en pharmacie, même en cas de doute. En France, la contraception d’urgence hormonale y est gratuite et sans ordonnance.</Text>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Contraception orale</Text>
      <Text style={styles.text}>À prendre le plus tôt possible. Le délai maximal après le rapport est de 72 h pour le lévonorgestrel et de 120 h pour l’ulipristal. Signalez vos traitements et demandez quand reprendre votre contraception habituelle.</Text>
      <Text style={styles.text}>Effets possibles : nausées (parfois vomissements, à signaler si cela survient dans les 3 h après la prise, car il faut alors reprendre un comprimé), maux de tête, fatigue, vertiges, douleurs au ventre, tension des seins. Les règles peuvent aussi arriver en avance ou en retard, avec des saignements irréguliers jusqu’aux suivantes. Consultez si elles ont plus d’une semaine de retard : faites alors un test de grossesse.</Text>
      <Source label="Délais · Santé publique France" url={url + 'quels-sont-les-delais'} />
    </Card>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>DIU au cuivre</Text>
      <Text style={styles.text}>Contactez sans attendre une sage-femme ou un médecin pour évaluer la possibilité d’une pose dans les 5 jours. Le DIU peut ensuite rester en place comme contraception régulière.</Text>
      <Text style={styles.text}>La pose peut être douloureuse : crampes semblables à de fortes douleurs de règles pendant la pose, parfois un malaise, puis des crampes et des saignements dans les jours suivants. Le ressenti varie beaucoup d’une personne à l’autre, et il est plus marqué si vous n’avez jamais accouché. Vous pouvez demander à l’avance un antidouleur avant la pose. Consultez en cas de fièvre, de douleurs fortes qui persistent ou de pertes anormales.</Text>
      <Source label="Où consulter · Santé publique France" url={url + 'ou-se-la-procurer'} />
    </Card>
    <Card>
      <Text accessibilityRole="header" style={styles.subtitle}>Dépistage des IST</Text>
      <Text style={styles.text}>La contraception d’urgence ne protège pas des IST. Après un rapport sans préservatif ou avec un préservatif défaillant, consultez un médecin, une sage-femme ou un centre de santé sexuelle. Un traitement post-exposition au VIH est possible dans les 48 h aux urgences. Un dépistage (VIH, hépatites, chlamydia, gonocoque, syphilis) est conseillé, avec un contrôle quelques semaines plus tard. En France, le dépistage est gratuit en CeGIDD et en centre de santé sexuelle.</Text>
    </Card>
  </>;
}
