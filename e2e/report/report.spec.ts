import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { openTool, test, withoutSharing } from '../reminders/site';

const note = '<img src=x onerror="document.title=1"> Note fictive ' + 'assez longue pour remplir la page. '.repeat(400) + 'FIN';
const report = '#lunea-impression';
async function prepare(page: Page) {
  // Headless browsers open no print window: the call is recorded instead.
  await page.addInitScript(() => { Object.assign(window, { prints: 0 }); window.print = () => { (window as unknown as { prints: number }).prints++; }; });
  await page.goto('/app/');
  // Under load, Playwright's WebKit sometimes loses the focus before typing: no input event reaches the page.
  await expect(async () => {
    await page.getByLabel(/^Notes/).first().fill(note);
    await expect(page.getByLabel(/^Notes/).first()).toHaveValue(note, { timeout: 500 });
  }).toPass();
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.getByRole('button', { name: 'OK' }).click();
  await openTool(page, /Rapport/);
  await page.getByRole('switch', { name: 'Inclure les notes' }).click();
  await expect(page.getByRole('switch', { name: 'Inclure les notes' })).toBeChecked();
}

test('imprime seulement le rapport, sur fond clair, puis n’en garde rien', async ({ page, browserName }) => {
  await prepare(page);
  const title = await page.title();
  await page.getByRole('button', { name: 'Imprimer ou enregistrer en PDF' }).click();
  expect(await page.evaluate(() => (window as unknown as { prints: number }).prints)).toBe(1);
  expect(await page.title()).toBe('Rapport Lunea');
  await expect(page.locator(report)).toBeHidden();
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
  await expect(page.locator(report)).toBeVisible();
  await expect(page.locator(report)).toContainText('<img src=x onerror=');
  await expect(page.locator(`${report} img`)).toHaveCount(0);
  await expect(page.locator('#root')).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
  // The whole document must flow: a fixed height would print a single page.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(3000);
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length).toBeGreaterThan(2);
  }
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator(report)).toHaveCount(1);
  await page.getByRole('tab', { name: 'Plus' }).click();
  await expect(page.locator(report)).toHaveCount(0);
  expect(await page.title()).toBe(title);
  expect(await page.evaluate(() => [document.body, document.head].some(item => item.innerHTML.includes('Rapport Lunea') || item.innerHTML.includes('@media print')))).toBe(false);
});

test('enregistre un fichier HTML après avertissement', async ({ page }) => {
  await withoutSharing(page);
  await prepare(page);
  await page.getByRole('button', { name: 'Enregistrer en fichier HTML' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('sans phrase secrète');
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Enregistrer le fichier' }).click();
  const file = await event, text = await readFile(await file.path(), 'utf8');
  expect(file.suggestedFilename()).toMatch(/^Lunea-rapport-\d{4}-\d{2}-\d{2}\.html$/);
  expect(text).toContain('&lt;img src=x');
  expect(text).not.toContain('<img');
});
