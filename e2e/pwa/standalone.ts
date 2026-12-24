import type { BrowserContext, Page } from '@playwright/test';

/**
 * Playwright's iPhone behaves like Safari outside the installed app (navigator.standalone === false) and gets the
 * installation guide instead of the journal. Call before `goto` to test the installed app. No effect elsewhere.
 */
export const simulateStandalone = (target: Page | BrowserContext, installed = true) => target.addInitScript(value => {
  if ('standalone' in Navigator.prototype) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => value, configurable: true });
}, installed);
