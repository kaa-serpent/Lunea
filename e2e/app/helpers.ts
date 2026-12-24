import { expect, type Page } from '@playwright/test';
import { test as base } from '../profile';
import { simulateStandalone } from '../pwa/standalone';

export const PHRASE = 'phrase fictive été', OTHER = 'autre phrase fictive';
/** Argon2id takes a second or more, longer when every test runs at once. */
export const SLOW = { timeout: 30_000 };

export const test = base.extend<{ errors: string[] }>({
  context: async ({ context }, use) => { await simulateStandalone(context); await use(context); },
  errors: [async ({ context }, use) => {
    const errors: string[] = [];
    context.on('weberror', error => errors.push(String(error.error())));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});
export { expect };

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
export const tab = (page: Page, name: string) => page.getByRole('tab', { name });
export const notes = (page: Page) => page.getByLabel('Notes et impact sur le quotidien');
export const dialog = (page: Page) => page.getByRole('alertdialog');
export async function open(page: Page) {
  await page.goto('/app/');
  await expect(tab(page, 'Journal')).toBeVisible();
}
export async function write(page: Page, text: string) {
  await notes(page).fill(text);
  await expect(notes(page)).toHaveValue(text);
}
/** Number of history entries the app has added. */
export const depth = (page: Page) => page.evaluate(() => (history.state as { lunea?: number } | null)?.lunea ?? 0);
export async function save(page: Page, text: string) {
  await write(page, text);
  await button(page, /^Enregistrer/).click();
  await expect(dialog(page)).toContainText('Journal enregistré');
  await button(page, 'OK').click();
}
export async function openSettings(page: Page) {
  await tab(page, 'Plus').click();
  await button(page, /^Réglages/).click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
}
export async function enableLock(page: Page, phrase = PHRASE) {
  await openSettings(page);
  await button(page, 'Activer le verrouillage').click();
  await page.getByLabel(/^Nouvelle phrase/).fill(phrase);
  await page.getByLabel('Confirmer la nouvelle phrase').fill(phrase);
  await button(page, 'Activer').click();
  await expect(page.getByText('Verrouillage activé.')).toBeVisible(SLOW);
}
export const lockTitle = (page: Page) => page.getByRole('heading', { name: 'Votre journal est verrouillé' });
export async function unlock(page: Page, phrase = PHRASE) {
  await page.getByLabel('Phrase de verrouillage').fill(phrase);
  await button(page, 'Déverrouiller').click();
}
/** Neither engine really hides a page under automation: same property and same event as the browser. */
export const setHidden = (page: Page, hidden: boolean) => page.evaluate(value => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
/** Changes the stored records from outside the vault, to damage them. */
export const damage = (page: Page, kinds: ('courant' | 'precedent')[], format?: number) => page.evaluate(({ kinds, format }) => new Promise<void>((resolve, reject) => {
  const request = indexedDB.open('lunea');
  request.onerror = () => reject(request.error);
  request.onsuccess = () => {
    const database = request.result, transaction = database.transaction('coffre', 'readwrite'), store = transaction.objectStore('coffre');
    for (const kind of kinds) {
      const get = store.get(kind);
      get.onsuccess = () => {
        const record = get.result;
        if (format) record.format = format; else record.cipher[0] ^= 1;
        store.put(record, kind);
      };
    }
    transaction.oncomplete = () => { database.close(); resolve(); };
    transaction.onabort = () => reject(transaction.error);
  };
}), { kinds, format });
