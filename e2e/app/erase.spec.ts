import type { Page } from '@playwright/test';
import { button, dialog, enableLock, expect, lockTitle, notes, open, openSettings, save, setHidden, SLOW, tab, test, unlock } from './helpers';

const NOTE = 'note-fictive-9182';
const keys = ['lunea.sauvegarde.date', 'lunea.sauvegarde.rappel', 'lunea.verrou.delai', 'lunea.apparence', 'ansm.gynecologie.v1', 'lunea.rappels.vus'];
/** Fills everything Lunea may keep outside the journal, including a schedule left by the notifications. */
const leaveTraces = (page: Page, notified = false) => page.evaluate(async ({ names, notified }) => {
  for (const name of names) localStorage.setItem(name, 'ancienne-valeur');
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('lunea-rappels', 1);
    request.onupgradeneeded = () => { for (const name of ['echeances', 'notifiees']) request.result.createObjectStore(name, { keyPath: 'at' }).put({ at: 1, text: 'ancienne échéance' }); };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  // Automation grants no periodic synchronisation: only its presence matters for the erasure.
  const registration = await navigator.serviceWorker.ready;
  Object.defineProperty(registration, 'periodicSync', { configurable: true, value: { register: async () => {}, unregister: async () => {}, getTags: async () => notified ? ['lunea-rappels'] : [] } });
  Object.defineProperty(navigator.serviceWorker, 'getRegistration', { configurable: true, value: async () => registration });
  Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: notified ? 'granted' : 'default' } });
}, { names: keys, notified });
const traces = (page: Page) => page.evaluate(async names => ({
  databases: (await indexedDB.databases()).map(item => item.name),
  // Only the old values matter: the app may write fresh ones at any time.
  values: names.filter(name => localStorage.getItem(name) === 'ancienne-valeur'),
}), keys);

test('l’effacement depuis les réglages ne laisse rien hors du journal', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await openSettings(page);
  await leaveTraces(page);
  await button(page, 'Effacer toutes les données').click();
  await button(page, 'Tout effacer').click();
  await expect.poll(() => traces(page)).toEqual({ databases: ['lunea'], values: [] });
  await tab(page, 'Journal').click();
  await expect(notes(page)).toHaveValue('');
});

test('l’effacement après une phrase oubliée non plus', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await enableLock(page);
  await page.reload();
  await button(page, 'Phrase oubliée ?').click();
  await leaveTraces(page);
  await page.getByLabel('Pour continuer, écrivez EFFACER').fill('EFFACER');
  await button(page, 'Effacer le journal').click();
  await button(page, 'Effacer définitivement').click();
  await expect(notes(page)).toHaveValue('');
  expect(await traces(page)).toEqual({ databases: ['lunea'], values: [] });
  await expect(dialog(page)).toBeHidden();
});

test('un échec sur les rappels n’empêche ni ne masque l’effacement du journal', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await openSettings(page);
  await leaveTraces(page, true);
  await page.evaluate(() => { IDBFactory.prototype.deleteDatabase = () => { throw new Error('refus fictif'); }; });
  await button(page, 'Effacer toutes les données').click();
  await button(page, 'Tout effacer').click();
  await expect(dialog(page)).toContainText('Journal effacé');
  await button(page, 'OK').click();
  await tab(page, 'Journal').click();
  await expect(notes(page)).toHaveValue('');
});

test('le verrou laisse finir l’impression, puis retire le rapport au retour', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => {}; });
  await open(page);
  await save(page, NOTE);
  await enableLock(page);
  await tab(page, 'Plus').click();
  await button(page, /^Rapport/).click();
  await page.getByRole('switch', { name: 'Inclure les notes' }).click();
  await button(page, 'Imprimer ou enregistrer en PDF').click();
  const report = page.locator('#lunea-impression');
  await expect(report).toHaveCount(1);
  // The print window covers the page before announcing anything: the journal locks, the paper keeps its content.
  await setHidden(page, true);
  await page.emulateMedia({ media: 'print' });
  await expect(report).toBeVisible();
  await expect(report).toContainText(NOTE);
  await expect(page.locator('#root')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await setHidden(page, false);
  await expect(lockTitle(page)).toBeVisible();
  await expect(report).toHaveCount(0);
  expect(await page.evaluate(note => document.documentElement.outerHTML.includes(note), NOTE)).toBe(false);
  await unlock(page);
  await expect(page.getByRole('heading', { name: 'Votre rapport' })).toBeVisible(SLOW);
});
