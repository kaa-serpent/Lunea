import { expect } from '@playwright/test';
import { test } from './profile';
import { simulateStandalone } from './pwa/standalone';

test('retrouve la journée après un rechargement', async ({ page }) => {
  await simulateStandalone(page);
  await page.goto('/app/');
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
  await expect(page.getByText('Journées enregistrées sur cet appareil : 1.')).toBeVisible();
});
