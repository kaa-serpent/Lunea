import { expect, test } from '@playwright/test';
import { simulateStandalone } from './pwa/standalone';

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  await simulateStandalone(page);
  await page.goto('/app/');
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('affiche les cinq onglets sans erreur', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(String(error)));
  for (const name of ['Calendrier', 'Analyses', 'Contraception', 'Plus', 'Journal']) {
    await page.getByRole('tab', { name }).click();
    await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
  }
  expect(errors).toEqual([]);
});

test('demande confirmation avant d’effacer, puis enregistre une journée', async ({ page }) => {
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Réglages/ }).click();
  const erase = page.getByRole('button', { name: 'Effacer toutes les données' });
  await erase.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Effacer toutes les données ?');
  await expect(dialog.getByRole('button', { name: 'Annuler' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[aria-modal]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(erase).toBeFocused();
  await page.getByRole('tab', { name: 'Journal' }).click();
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
});
