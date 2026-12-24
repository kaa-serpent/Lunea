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

test('garde le champ actif quand la page défile', async ({ page }) => {
  await simulateStandalone(page);
  await page.goto('/app/');
  const notes = page.getByLabel(/^Notes/).first();
  await notes.focus();
  // A browser scrolls by itself to show the field above the keyboard.
  await notes.evaluate(async field => {
    let parent = field.parentElement!;
    while (parent.scrollHeight <= parent.clientHeight || getComputedStyle(parent).overflowY === 'visible') parent = parent.parentElement!;
    const before = parent.scrollTop;
    parent.scrollTop += before > 40 ? -40 : 40;
    await new Promise(resolve => setTimeout(resolve, 300));
    if (parent.scrollTop === before) throw new Error('Aucun défilement');
  });
  await expect(notes).toBeFocused();
});
