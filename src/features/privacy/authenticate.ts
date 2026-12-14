import * as LocalAuthentication from 'expo-local-authentication';

/** Only successful device authentication (biometrics or device code) enables the lock. */
export async function authenticate(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Déverrouiller Lunea',
      cancelLabel: 'Annuler',
      disableDeviceFallback: false,
      fallbackLabel: 'Utiliser le code du téléphone',
    });
    return result.success;
  } catch {
    return false;
  }
}
