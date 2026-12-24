import { describe as suite, expect, test } from 'vitest';
import { describe } from './environment';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const android = 'Mozilla/5.0 (Linux; Android 16; Pixel 9';
const read = (userAgent: string, more = {}) => describe({ userAgent, touchPoints: 5, standaloneDisplay: false, ...more });

suite('environnement', () => {
  test('reconnaît iPhone, iPad, Android et ordinateur', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';
    expect(read(`${iphone} Version/18.6 Mobile/15E148 Safari/604.1`)).toEqual({ device: 'ios', installed: false, embedded: false });
    expect(read(mac).device).toBe('ios');
    expect(read(mac, { touchPoints: 0 }).device).toBe('computer');
    expect(read(`${android}) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36`)).toEqual({ device: 'android', installed: false, embedded: false });
  });
  test.each([
    `${iphone} Mobile/15E148 Instagram 400.0.0.0 (iPhone17,1; iOS 18_6; fr_FR)`,
    `${iphone} Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]`,
    `${iphone} Mobile/15E148`,
    `${android}; wv) AppleWebKit/537.36 Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36`,
    `${android}) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 400.0.0.0 Android`,
  ])('signale un navigateur intégré : %s', userAgent => expect(read(userAgent).embedded).toBe(true));
  test('ne prend pas une app installée pour un navigateur intégré', () => {
    expect(read(`${iphone} Mobile/15E148`, { standalone: true })).toEqual({ device: 'ios', installed: true, embedded: false });
  });
});
