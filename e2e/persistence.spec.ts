import { expect } from '@playwright/test';
import { test } from './profile';

test('retrouve la journée après un rechargement', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
  await expect(page.getByText('Journées enregistrées sur cet appareil : 1.')).toBeVisible();
});
