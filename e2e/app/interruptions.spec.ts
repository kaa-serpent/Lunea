import type { Page } from '@playwright/test';
import { button, dialog, enableLock, expect, lockTitle, notes, open, save, setHidden, SLOW, tab, test, unlock, write } from './helpers';

const found = (page: Page) => page.getByText(/^Saisie non enregistrée retrouvée/);
const day = (page: Page, text: string) => page.getByRole('button', { name: new RegExp(`Choisir une date. .*${text}`) });
/** Every stored record, as text: clear content would show. */
const stored = (page: Page) => page.evaluate(() => new Promise<Record<string, string>>(resolve => {
  const request = indexedDB.open('lunea');
  request.onsuccess = () => {
    const database = request.result, store = database.transaction('coffre').objectStore('coffre'), keys = store.getAllKeys(), values = store.getAll();
    values.onsuccess = () => {
      database.close();
      resolve(Object.fromEntries(keys.result.map((key, i) => [String(key), JSON.stringify(values.result[i], (_, value) => value instanceof Uint8Array ? new TextDecoder().decode(value) : value)])));
    };
  };
}));
const kept = (page: Page) => expect.poll(async () => 'brouillon' in await stored(page));

test('au matin, une app restée ouverte passe à la nouvelle journée', async ({ page }) => {
  await page.clock.setFixedTime('2026-03-05T21:00:00+01:00');
  await open(page);
  await save(page, 'jeudi soir');
  await setHidden(page, true);
  await page.clock.setFixedTime('2026-03-06T08:00:00+01:00');
  await setHidden(page, false);
  await expect(day(page, '6 mars')).toBeVisible();
  await expect(notes(page)).toHaveValue('');
  await save(page, 'vendredi matin');
  await button(page, 'Jour précédent').click();
  await expect(notes(page)).toHaveValue('jeudi soir');
});

test('un brouillon commencé avant minuit garde sa date et le dit', async ({ page }) => {
  await page.clock.setFixedTime('2026-03-05T23:50:00+01:00');
  await open(page);
  await write(page, 'jeudi soir');
  await setHidden(page, true);
  await page.clock.setFixedTime('2026-03-06T00:10:00+01:00');
  await setHidden(page, false);
  await expect(page.getByText('Le jour a changé : cette saisie concerne le jeudi 5 mars 2026.')).toBeVisible();
  await button(page, /^Enregistrer/).click();
  await expect(dialog(page)).toContainText('Journal enregistré');
  await button(page, 'OK').click();
  await expect(day(page, '6 mars')).toBeVisible();
  await button(page, 'Jour précédent').click();
  await expect(notes(page)).toHaveValue('jeudi soir');
});

test('retrouve une saisie non enregistrée quand le téléphone a fermé l’app', async ({ page, context }) => {
  await open(page);
  await write(page, 'saisie interrompue');
  await kept(page).toBe(true);
  expect(Object.values(await stored(page)).join()).not.toContain('interrompue');
  await page.close();
  const next = await context.newPage();
  await open(next);
  await expect(notes(next)).toHaveValue('saisie interrompue');
  await expect(found(next)).toBeVisible();
  await button(next, /^Enregistrer/).click();
  await expect(dialog(next)).toContainText('Journal enregistré');
  await kept(next).toBe(false);
  await next.reload();
  await expect(notes(next)).toHaveValue('saisie interrompue');
  await expect(found(next)).toBeHidden();
});

test('une saisie abandonnée ne revient pas, celle d’une autre fenêtre non plus', async ({ page, context }) => {
  await open(page);
  await write(page, 'en cours');
  await kept(page).toBe(true);
  const other = await context.newPage();
  await open(other);
  await expect(notes(other)).toHaveValue('');
  await tab(page, 'Plus').click();
  await button(page, /^Réglages/).click();
  await button(page, 'Continuer sans enregistrer').click();
  await kept(page).toBe(false);
  await page.reload();
  await expect(tab(page, 'Journal')).toBeVisible();
  await expect(notes(page)).toHaveValue('');
});

test('avec le verrou, la saisie attend la phrase et reste chiffrée', async ({ page, context }) => {
  await open(page);
  await enableLock(page);
  await tab(page, 'Journal').click();
  await write(page, 'saisie verrouillée');
  await setHidden(page, true);
  await kept(page).toBe(true);
  expect(Object.values(await stored(page)).join()).not.toContain('verrouillée');
  await page.close();
  const next = await context.newPage();
  await next.goto('/app/');
  await expect(lockTitle(next)).toBeVisible();
  await expect(notes(next)).toHaveCount(0);
  await unlock(next);
  await expect(notes(next)).toHaveValue('saisie verrouillée', SLOW);
});

test('importe un fichier choisi pendant que le verrou se ferme', async ({ page }) => {
  await open(page);
  await enableLock(page);
  await button(page, /Retour à mon espace/).click();
  await button(page, /^Sauvegardes/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Choisir un fichier CSV ou JSON').click();
  const files = await chooser;
  await setHidden(page, true);
  await files.setFiles({ name: 'fictif.csv', mimeType: 'text/csv', buffer: Buffer.from('date,flow\n2026-03-01,light\n') });
  await setHidden(page, false);
  await unlock(page);
  await expect(page.getByText('Vérifier avant d’appliquer')).toBeVisible(SLOW);
  await button(page, 'Appliquer').click();
  await expect(page.getByText('Import terminé. Journées ajoutées : 1.')).toBeVisible();
});
