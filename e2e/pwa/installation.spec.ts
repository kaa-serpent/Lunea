import { expect, test } from '@playwright/test';
import { simulateStandalone } from './standalone';

test('Safari iOS : invitation à installer au lieu du journal', async ({ page }, { project }) => {
  test.skip(project.name !== 'iphone');
  // Not simulated: Playwright's WebKit reports false by itself, as Safari does.
  expect(await page.evaluate(() => (navigator as Navigator & { standalone?: boolean }).standalone)).toBe(false);
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: 'Installez Lunea pour commencer' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Journal' })).toHaveCount(0);
});

test('app installée sur iPhone : journal sans invitation', async ({ page }, { project }) => {
  test.skip(project.name !== 'iphone');
  await simulateStandalone(page);
  await page.goto('/app/');
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  await expect(page.getByText('Gardez Lunea sur votre écran d’accueil.')).toHaveCount(0);
});

test('Android : journal utilisable, invitation discrète et masquable', async ({ page }, { project }) => {
  test.skip(project.name !== 'android');
  await page.goto('/app/');
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  await page.getByRole('button', { name: 'Masquer l’invitation à installer' }).click();
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  await expect(page.getByText('Gardez Lunea sur votre écran d’accueil.')).toHaveCount(0);
});
