// Shared with the presentation page: scripts/build-pwa.mjs strips the types and serves this file as is.
// Keep it free of imports and of syntax that type stripping cannot remove (enum, namespace).
export type Device = 'ios' | 'android' | 'computer';
export interface Environment {
  device: Device;
  /** Opened as an installed application, not in a browser tab. */
  installed: boolean;
  /** Browser embedded in another app (Instagram, Facebook…): installation is impossible there. */
  embedded: boolean;
}
interface Signals { userAgent: string; touchPoints: number; standalone?: boolean; standaloneDisplay: boolean }

const embeddedBrowser = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|MessengerLite|Snapchat|musical_ly|BytedanceWebview|TikTok|Pinterest\/|LinkedInApp|Twitter for|\bLine\/|\bGSA\/|; wv\)/i;

export function describe({ userAgent, touchPoints, standalone, standaloneDisplay }: Signals): Environment {
  // An iPad announces itself as a Mac, but no Mac has a touch screen.
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  const device = ios ? 'ios' : /Android/.test(userAgent) ? 'android' : 'computer';
  const installed = standalone === true || standaloneDisplay;
  // iOS web views drop the « Safari/ » token that every full browser keeps. So do installed apps.
  const embedded = !installed && (embeddedBrowser.test(userAgent) || (ios && !/Safari\//.test(userAgent)));
  return { device, installed, embedded };
}

export function readEnvironment(): Environment {
  return describe({
    userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints ?? 0,
    standalone: (navigator as Navigator & { standalone?: boolean }).standalone,
    standaloneDisplay: matchMedia('(display-mode: standalone)').matches,
  });
}

/** On iOS, the browser and the installed app may not share their storage: a journal started in Safari would seem lost. */
export function mustInstallFirst(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === false && readEnvironment().device === 'ios';
}
