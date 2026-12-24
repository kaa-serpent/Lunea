import type { Page } from '@playwright/test';
import { button, expect, notes, open, openSettings, save, tab, test, write } from './helpers';
import { Site } from '../pwa/site';

test('bandeau de mise à jour bloqué par un brouillon', async ({ page }) => {
  const site = new Site();
  await site.start();
  try {
    await page.goto(`${site.origin}/app/`);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await write(page, 'brouillon fictif');
    site.publish('Lunea N+1');
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    const apply = button(page, 'Mettre à jour');
    await expect(apply).toBeDisabled();
    await expect(page.getByText('Enregistrez votre saisie pour pouvoir l’appliquer.')).toBeVisible();
    await save(page, 'brouillon fictif');
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(page).toHaveTitle('Lunea N+1');
    await expect(notes(page)).toHaveValue('brouillon fictif');
  } finally { await site.remove(); }
});

test('rappelle la sauvegarde après trois journées et indique l’état du stockage', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Pensez à votre sauvegarde')).toHaveCount(0);
  for (let day = 0; day < 3; day++) { await save(page, `journée fictive ${day}`); await button(page, 'Jour précédent').click(); }
  await expect(page.getByText('Pensez à votre sauvegarde')).toBeVisible();
  await button(page, 'Faire une sauvegarde').click();
  await expect(page.getByRole('heading', { name: 'Stockage sur cet appareil' })).toBeVisible();
  await expect(page.getByText(/^(Le navigateur (s’est engagé|peut effacer)|Ce navigateur ne dit pas)/)).toBeVisible();
  await tab(page, 'Plus').click();
  await button(page, 'Plus tard').click();
  await tab(page, 'Journal').click();
  await expect(page.getByText('Pensez à votre sauvegarde')).toHaveCount(0);
});

test('un champ garde la saisie quand la page défile jusqu’à lui', async ({ page }) => {
  await open(page);
  // React Native Web can drop the focus at the first scroll, which closes the keyboard of a phone.
  await notes(page).evaluate(field => { field.scrollIntoView({ block: 'end' }); field.focus(); field.scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(300);
  await expect(notes(page)).toBeFocused();
  await page.keyboard.type('texte fictif');
  await expect(notes(page)).toHaveValue('texte fictif');
});

test('le clavier virtuel ne recouvre ni le champ ni le bouton d’enregistrement', async ({ page }) => {
  // Automation shows no real keyboard: only the reaction to the visible area is tested.
  await page.addInitScript(() => {
    const view = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: view });
  });
  await open(page);
  await notes(page).focus();
  await expect(notes(page)).toBeFocused();
  await page.evaluate(() => { const view = visualViewport as unknown as { height: number } & EventTarget; view.height = 380; view.dispatchEvent(new Event('resize')); });
  for (const item of [notes(page), button(page, /^Enregistrer/)]) {
    await expect.poll(async () => { const box = (await item.boundingBox())!; return box.y >= 0 && box.y + box.height <= 381 ? 'visible' : JSON.stringify(box); }).toBe('visible');
  }
});

const overflow = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('#root *'))
  .filter(node => node.checkVisibility() && !node.closest('svg') && node.getBoundingClientRect().width > 0 && (node.getBoundingClientRect().right > innerWidth + 1 || node.getBoundingClientRect().left < -1))
  .map(node => node.textContent?.slice(0, 40)));
test('tient en 360 et 1280 px, dans les quatre apparences, avec des commandes nommées', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 780 });
    for (const theme of ['Prune', 'Sombre', 'Comme l’appareil', 'Clair']) {
      await openSettings(page);
      await button(page, theme).click();
      await expect(button(page, theme)).toHaveAttribute('aria-pressed', 'true');
      for (const name of ['Journal', 'Calendrier', 'Analyses', 'Contraception', 'Plus', 'Réglages', 'Sauvegardes', 'Rapport']) {
        if (['Réglages', 'Sauvegardes', 'Rapport'].includes(name)) { await tab(page, 'Plus').click(); await button(page, new RegExp(`^${name}`)).click(); }
        else await tab(page, name).click();
        expect(await overflow(page), `${name}, ${theme}, ${width} px`).toEqual([]);
        for (const role of ['button', 'textbox', 'switch', 'tab'] as const) await expect(page.getByRole(role, { name: /^$/ }), `${role} sans nom, ${name}`).toHaveCount(0);
      }
    }
  }
});

test('n’annonce plus de fonction native', async ({ page }) => {
  await open(page);
  for (const name of ['Journal', 'Plus', 'Réglages', 'Sauvegardes']) {
    if (name === 'Réglages' || name === 'Sauvegardes') { await tab(page, 'Plus').click(); await button(page, new RegExp(`^${name}`)).click(); }
    else await tab(page, name).click();
    expect(await page.locator('#root').innerText()).not.toMatch(/widget|empreinte|face id|biométri|play store|app store|réglages du téléphone/i);
  }
});
