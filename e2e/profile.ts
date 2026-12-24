import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base } from '@playwright/test';

/**
 * Uses a profile stored on disk, like an installed application. Playwright contexts are otherwise private
 * browsing, where WebKit keeps IndexedDB in memory and loses it when its storage process restarts.
 */
export const test = base.extend({
  context: async ({ playwright, browserName, contextOptions, baseURL, userAgent, viewport, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId }, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'lunea-e2e-'));
    const context = await playwright[browserName].launchPersistentContext(profile, { ...contextOptions, baseURL, userAgent, viewport, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId });
    try { await use(context); }
    finally { await context.close(); await rm(profile, { recursive: true, force: true }); }
  },
  page: async ({ context }, use) => use(await context.newPage()),
});
