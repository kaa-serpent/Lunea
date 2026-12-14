import { Alert } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

export async function sharePdf(html: string) {
  let temporaryUri: string | undefined;
  try {
    if (!await Sharing.isAvailableAsync()) { Alert.alert('Partage indisponible', 'Le partage de fichier n’est pas disponible sur cet appareil.'); return; }
    const file = await Print.printToFileAsync({ html });
    temporaryUri = file.uri;
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Partager le rapport Lunea', UTI: 'com.adobe.pdf' });
  } catch { Alert.alert('Export impossible', 'Le rapport n’a pas pu être partagé. Réessayez.'); } finally {
    if (temporaryUri) {
      try { await FileSystem.deleteAsync(temporaryUri, { idempotent: true }); } catch { Alert.alert("Nettoyage impossible", "Le fichier temporaire n’a pas pu être supprimé."); }
    }
  }
}
