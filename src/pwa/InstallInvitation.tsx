import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Icon, useTheme } from '../ui';
import { readEnvironment } from './environment';
import { promptInstallation, useCanPromptInstallation } from './installation';
import { strip } from './strip';

const key = 'lunea.invitation.masquee';
const wasHidden = () => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };

/** Android and computers: the app stays usable in the browser, the installation is only suggested. */
export function InstallInvitation() {
  const { colors, styles } = useTheme(), canPrompt = useCanPromptInstallation();
  const [hidden, setHidden] = useState(() => readEnvironment().installed || wasHidden());
  if (hidden) return null;
  const hide = () => { try { localStorage.setItem(key, '1'); } catch { /* The invitation simply comes back next time. */ } setHidden(true); };
  // The guide opens in another tab, so a draft in progress stays in place.
  const install = async () => { if (!canPrompt) window.open('/#installer', '_blank', 'noopener'); else if (await promptInstallation()) setHidden(true); };
  return <View style={[strip.box, { backgroundColor: colors.paper, borderColor: colors.line, flexWrap: 'nowrap' }]}>
    <Text style={[styles.muted, { flex: 1 }]}>Gardez Lunea sur votre écran d’accueil.</Text>
    <Button variant="secondary" title={canPrompt ? 'Installer' : 'Comment faire'} onPress={() => void install()} />
    <Pressable accessibilityRole="button" accessibilityLabel="Masquer l’invitation à installer" onPress={hide} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="close" size={22} color={colors.muted} />
    </Pressable>
  </View>;
}
