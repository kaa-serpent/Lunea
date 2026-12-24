import { expect } from '@playwright/test';
import { test } from '../reminders/site';

const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>ANSM</title><item><title>Contraception : actualité fictive</title>
  <link>https://ansm.sante.fr/actualites/fictive</link><pubDate>Mon, 14 Dec 2026 16:00:06 +0100</pubDate></item></channel></rss>`;

test('lit les trois flux par le relais, puis garde l’historique quand il répond mal', async ({ page }) => {
  const asked: string[] = [], outside: string[] = [];
  let failing = false;
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== 'localhost') outside.push(request.url()); });
  await page.route('**/api/ansm/*', route => {
    asked.push(new URL(route.request().url()).pathname);
    return route.fulfill(failing ? { status: 200, contentType: 'text/html', body: '<!doctype html><title>Lunea</title>' } : { contentType: 'application/xml; charset=utf-8', body: feed });
  });
  await page.goto('/app/');
  await page.getByRole('tab', { name: 'Contraception' }).click();
  await page.getByRole('button', { name: 'Pilules', exact: true }).click();
  await page.getByRole('button', { name: /Actualités de l’ANSM \(1\)/ }).click();
  await expect(page.getByRole('link', { name: /actualité fictive/ })).toBeVisible();
  await expect(page.getByText(/Le serveur de Lunea relaie ces flux : l’ANSM ne voit pas votre adresse IP/)).toBeVisible();
  expect(asked.sort()).toEqual(['/api/ansm/actualites', '/api/ansm/disponibilite_produits_sante', '/api/ansm/informations_securite']);
  failing = true;
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.getByText('Actualités indisponibles. Historique conservé.')).toBeVisible();
  await expect(page.getByRole('link', { name: /actualité fictive/ })).toBeVisible();
  expect(outside).toEqual([]);
});
