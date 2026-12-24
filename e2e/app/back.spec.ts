import type { Page } from '@playwright/test';
import { button, dialog, expect, notes, open, openSettings, save, tab, test, write } from './helpers';

const depth = (page: Page) => page.evaluate(() => (history.state as { lunea?: number } | null)?.lunea ?? 0);
const selected = (page: Page, name: string) => expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');

test('ferme le dialogue, le sous-écran puis l’onglet, et laisse enfin quitter', async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  await open(page);
  await openSettings(page);
  await button(page, 'Activer le verrouillage').click();
  await button(page, 'Effacer toutes les données').click();
  await expect(dialog(page)).toBeVisible();
  await expect.poll(() => depth(page)).toBe(4);
  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByLabel('Confirmer la nouvelle phrase')).toBeVisible();
  await page.goBack();
  await expect(button(page, 'Activer le verrouillage')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Mon espace' })).toBeVisible();
  await page.goBack();
  await selected(page, 'Journal');
  await page.goBack();
  await expect(page).toHaveURL(/manifest/);
});

test('n’accumule aucune entrée, même après un rechargement', async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  await open(page);
  const start = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) for (const name of ['Calendrier', 'Analyses', 'Contraception', 'Plus', 'Journal']) {
    await tab(page, name).click();
    await expect.poll(() => depth(page)).toBe(name === 'Journal' ? 0 : 1);
  }
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(start + 1);
  await openSettings(page);
  await expect.poll(() => depth(page)).toBe(2);
  await page.reload();
  await selected(page, 'Journal');
  await expect.poll(() => depth(page)).toBe(0);
  await tab(page, 'Calendrier').click();
  await expect.poll(() => depth(page)).toBe(1);
  await page.goBack();
  await selected(page, 'Journal');
  await page.goForward();
  await expect.poll(() => depth(page)).toBe(0);
  await selected(page, 'Journal');
  await page.goBack();
  await expect(page).toHaveURL(/manifest/);
});

test('protège le brouillon, puis laisse quitter', async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  await open(page);
  await save(page, 'enregistré');
  await write(page, 'brouillon');
  await tab(page, 'Analyses').click();
  await expect.poll(() => depth(page)).toBe(2);
  await page.goBack();
  await selected(page, 'Journal');
  await expect(notes(page)).toHaveValue('brouillon');
  await page.goBack();
  await expect(dialog(page)).toContainText('Abandonner votre saisie ?');
  await expect.poll(() => depth(page)).toBe(2);
  await page.goBack(); // The same as « Rester ».
  await expect(dialog(page)).toBeHidden();
  await expect(notes(page)).toHaveValue('brouillon');
  await page.goBack();
  await dialog(page).getByRole('button', { name: 'Abandonner la saisie' }).click();
  await expect(notes(page)).toHaveValue('enregistré');
  await expect.poll(() => depth(page)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/manifest/);
});
