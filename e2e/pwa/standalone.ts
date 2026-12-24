import type { BrowserContext, Page } from '@playwright/test';

/**
 * On iPhone, Safari reports navigator.standalone === false outside the installed app, which shows the installation
 * guide instead of the journal. WebKit does so on macOS but lacks the property on Linux, hence the explicit value.
 * Call before `goto`. No effect on other devices.
 */
export const simulateStandalone = (target: Page | BrowserContext, installed = true) => target.addInitScript(value => {
  if (/iPhone/.test(navigator.userAgent)) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => value, configurable: true });
}, installed);
