import { expect } from '@playwright/test';
import { relay, test } from '../reminders/site';

const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>ANSM</title><item><title>Contraception : actualité fictive</title>
  <link>https://ansm.sante.fr/actualites/fictive</link><pubDate>Mon, 14 Dec 2026 16:00:06 +0100</pubDate></item></channel></rss>`;

test('lit les trois flux par le relais, puis garde l’historique quand il répond mal', async ({ page }) => {
  const outside: string[] = [];
  Object.assign(relay, { asked: [], type: 'application/xml; charset=utf-8', body: feed });
  page.on('request', request => { if (/^https?:/.test(request.url()) && new URL(request.url()).hostname !== 'localhost') outside.push(request.url()); });
  await page.goto('/app/');
  await page.getByRole('tab', { name: 'Contraception' }).click();
  await page.getByRole('button', { name: 'Pilules', exact: true }).click();
  await page.getByRole('button', { name: /Actualités de l’ANSM \(1\)/ }).click();
  await expect(page.getByRole('link', { name: /actualité fictive/ })).toBeVisible();
  await expect(page.getByText(/Le serveur de Lunea relaie ces flux : l’ANSM ne voit pas votre adresse IP/)).toBeVisible();
  expect(relay.asked.sort()).toEqual(['/api/ansm/actualites', '/api/ansm/disponibilite_produits_sante', '/api/ansm/informations_securite']);
  Object.assign(relay, { type: 'text/html', body: '<!doctype html><title>Lunea</title>' });
  await page.getByRole('button', { name: 'Actualiser', exact: true }).click();
  await expect(page.getByText('Actualités indisponibles. Historique conservé.')).toBeVisible();
  await expect(page.getByRole('link', { name: /actualité fictive/ })).toBeVisible();
  expect(outside).toEqual([]);
});
