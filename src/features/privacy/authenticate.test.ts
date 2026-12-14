import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as LocalAuthentication from 'expo-local-authentication';
import { authenticate } from './authenticate';

vi.mock('expo-local-authentication', () => ({
  hasHardwareAsync: vi.fn(),
  isEnrolledAsync: vi.fn(),
  authenticateAsync: vi.fn(),
}));

describe('device authentication', () => {
  beforeEach(() => { vi.resetAllMocks(); });

  it.each([
    [false, false],
    [true, false],
    [true, true],
  ])('allows native authentication with hardware=%s and biometrics enrolled=%s', async (hardware, enrolled) => {
    vi.mocked(LocalAuthentication.hasHardwareAsync).mockResolvedValue(hardware);
    vi.mocked(LocalAuthentication.isEnrolledAsync).mockResolvedValue(enrolled);
    vi.mocked(LocalAuthentication.authenticateAsync).mockResolvedValue({ success: true });

    expect(await authenticate()).toBe(true);
    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledExactlyOnceWith({
      promptMessage: 'Déverrouiller Lunea',
      cancelLabel: 'Annuler',
      disableDeviceFallback: false,
      fallbackLabel: 'Utiliser le code du téléphone',
    });
  });

  it.each(['user_cancel', 'authentication_failed', 'passcode_not_set', 'not_enrolled', 'lockout'] as const)(
    'keeps access denied on %s', async error => {
      vi.mocked(LocalAuthentication.authenticateAsync).mockResolvedValue({ success: false, error });
      expect(await authenticate()).toBe(false);
    },
  );

  it('keeps access denied when the native prompt throws', async () => {
    vi.mocked(LocalAuthentication.authenticateAsync).mockRejectedValue(new Error('Native authentication unavailable'));
    expect(await authenticate()).toBe(false);
  });
});
