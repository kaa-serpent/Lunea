import React from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Icon, useTheme } from '../ui';
import { readEnvironment } from './environment';

const steps = [
  ['share-outline', 'Touchez Partager', 'Le bouton est en bas de l’écran ou à côté de l’adresse. Si vous ne le voyez pas, ouvrez le menu •••.'],
  ['add-circle-outline', 'Choisissez « Sur l’écran d’accueil »', 'Faites défiler la liste si besoin. Si une option propose d’ouvrir la page comme une app, laissez-la activée.'],
  ['checkmark-circle-outline', 'Touchez « Ajouter »', 'Ouvrez ensuite Lunea depuis son icône.'],
] as const;

/** Replaces the journal in an iOS browser, so that no entry is written where the installed app may not find it. */
export function InstallGate() {
  const { colors, styles } = useTheme(), { embedded } = readEnvironment();
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={[styles.page, { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', paddingTop: 32 }]}>
      <Image source={require('../../assets/lunea-logo.png')} style={{ width: 72, height: 72, borderRadius: 18 }} accessible={false} />
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={styles.title}>Installez Lunea pour commencer</Text>
        <Text style={styles.text}>Votre journal s’écrit dans l’app installée. Ce que vous noteriez ici pourrait ne pas s’y retrouver.</Text>
      </View>
      {embedded ? <View style={styles.card}>
        <Text style={styles.subtitle}>Ouvrez d’abord cette page dans Safari</Text>
        <Text style={styles.text}>Vous êtes dans le navigateur d’une autre application, qui ne permet pas l’installation. Ouvrez son menu (•••), puis choisissez « Ouvrir dans Safari » ou « Ouvrir dans le navigateur ».</Text>
        <Text selectable style={[styles.label, { color: colors.accent }]}>{location.host}</Text>
      </View> : steps.map(([icon, title, detail], index) => <View key={title} style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={25} color={colors.accent} /></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={styles.label}>{index + 1}. {title}</Text><Text style={styles.muted}>{detail}</Text></View>
      </View>)}
    </ScrollView>
  </SafeAreaView></SafeAreaProvider>;
}
