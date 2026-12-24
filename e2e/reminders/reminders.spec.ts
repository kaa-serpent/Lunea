import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { openTool, test, withoutSharing } from './site';

const settings = /Réglages/;
const kindness = (page: Page) => page.getByRole('switch', { name: 'Petits mots doux' });
const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(item => item.name).sort());

test('active un rappel sans autorisation, puis le montre une seule fois à l’ouverture', async ({ page }) => {
  await page.addInitScript(() => { if ('Notification' in window) Notification.requestPermission = () => { throw new Error('Autorisation demandée sans geste dédié'); }; });
  await page.clock.install({ time: new Date('2026-03-04T12:00:00Z') });
  await page.goto('/app/');
  await openTool(page, settings);
  await kindness(page).click();
  await expect(kindness(page)).toBeChecked();
  await page.getByRole('switch', { name: 'Rappel quotidien' }).click();
  await expect(page.getByRole('switch', { name: 'Rappel quotidien' })).toBeChecked();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(page.getByRole('status')).toHaveCount(0);

  // The page is still open when the kind word comes due, at 14:00 in Paris.
  await page.clock.runFor('01:00:05');
  await expect(page.getByRole('status')).toHaveCount(1);
  await page.getByRole('button', { name: 'Fermer le petit mot' }).click();
  await expect(page.getByRole('status')).toHaveCount(0);

  await page.clock.setSystemTime(new Date('2026-03-05T08:00:00Z'));
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Rappel personnel prévu hier à 20:00.');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('status')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('lunea.rappels.vus'))).toMatch(/^\d{13}$/);
  expect(await databases(page)).toEqual(['lunea']);
});

test('remplit un fichier de calendrier neutre', async ({ page }) => {
  await withoutSharing(page);
  await page.goto('/app/');
  await openTool(page, settings);
  await page.getByRole('button', { name: 'Ajouter au calendrier' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Aucun rappel à ajouter');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Contraception', exact: true }).click();
  await page.getByLabel('Heure locale (HH:MM)').fill('08:15');
  await page.getByRole('button', { name: 'Ajouter cet horaire' }).click();
  await expect(page.getByRole('button', { name: /^Retirer · 08:15/ })).toBeVisible();
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Ajouter au calendrier' }).click();
  const file = await event, text = await readFile(await file.path(), 'utf8');
  expect(file.suggestedFilename()).toBe('rappels.ics');
  expect(text).toContain('SUMMARY:Rappel\r\n');
  expect(text).toMatch(/DTSTART;TZID=Europe\/Paris:\d{8}T081500\r\nDURATION:PT5M\r\nRRULE:FREQ=DAILY/);
  expect(text).not.toMatch(/lunea|contracep|pil/i);
});

test('n’annonce aucune notification quand le navigateur n’en est pas capable', async ({ page, browserName }) => {
  test.skip(browserName === 'chromium', 'Chromium propose la synchronisation périodique.');
  await page.goto('/app/');
  await openTool(page, settings);
  await expect(page.getByRole('button', { name: 'Ajouter au calendrier' })).toBeVisible();
  expect(await page.evaluate(() => 'periodicSync' in ServiceWorkerRegistration.prototype)).toBe(false);
  await expect(page.getByText(/notification/i)).toHaveCount(0);
});
