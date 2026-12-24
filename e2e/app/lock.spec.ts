import { button, damage, depth, dialog, enableLock, expect, lockTitle, notes, open, openSettings, OTHER, PHRASE, save, setHidden, SLOW, tab, test, unlock, write } from './helpers';

const NOTE = 'note-fictive-4417';

test('active, recharge, refuse, ouvre, change puis retire la phrase, avec le worker du bundle', async ({ page }) => {
  test.setTimeout(120_000);
  const workers: string[] = [];
  page.on('worker', worker => workers.push(worker.url()));
  await open(page);
  await save(page, NOTE);
  await openSettings(page);
  await button(page, 'Activer le verrouillage').click();
  await expect(page.getByText('Une phrase oubliée est irrécupérable')).toBeVisible();
  await page.getByLabel(/^Nouvelle phrase/).fill('court');
  await page.getByLabel('Confirmer la nouvelle phrase').fill('courte');
  await button(page, 'Activer').click();
  await expect(page.getByRole('alert')).toHaveText('Les deux phrases sont différentes.');
  await page.getByLabel('Confirmer la nouvelle phrase').fill('court');
  await button(page, 'Activer').click();
  await expect(page.getByRole('alert')).toContainText('au moins 8 caractères');
  await button(page, 'Annuler').click();
  await tab(page, 'Journal').click();
  await enableLock(page);
  expect(workers.length).toBeGreaterThan(0);
  for (const url of workers) expect(new URL(url).pathname).toMatch(/^\/_expo\/static\/js\/web\/backup-[0-9a-f]+\.js$/);

  // Watches the page from its first instant: nothing of the journal before the phrase.
  await page.addInitScript(note => {
    const state = window as unknown as { leaked: boolean };
    state.leaked = false;
    new MutationObserver(() => {
      const fields = Array.from(document.querySelectorAll('textarea, input'), field => (field as HTMLInputElement).value);
      if (document.documentElement.textContent!.includes(note) || fields.includes(note) || document.querySelector('[role=tab]')) state.leaked = true;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  }, NOTE);
  await page.reload();
  await expect(lockTitle(page)).toBeVisible();
  await unlock(page, 'mauvaise phrase');
  await expect(page.getByRole('status').filter({ hasText: 'Vérification' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText('Phrase de verrouillage incorrecte.', SLOW);
  expect(await page.evaluate(() => (window as unknown as { leaked: boolean }).leaked)).toBe(false);
  await page.getByLabel('Phrase de verrouillage').fill(PHRASE);
  await page.getByLabel('Phrase de verrouillage').press('Enter');
  await expect(notes(page)).toHaveValue(NOTE, SLOW);

  await openSettings(page);
  await button(page, 'Changer la phrase').click();
  await page.getByLabel('Phrase actuelle').fill('mauvaise phrase');
  await page.getByLabel(/^Nouvelle phrase/).fill(OTHER);
  await page.getByLabel('Confirmer la nouvelle phrase').fill(OTHER);
  await button(page, 'Enregistrer la nouvelle phrase').click();
  await expect(page.getByRole('alert')).toHaveText('Phrase de verrouillage incorrecte.', SLOW);
  await page.getByLabel('Phrase actuelle').fill(PHRASE);
  await button(page, 'Enregistrer la nouvelle phrase').click();
  await expect(page.getByText(/^Phrase changée/)).toBeVisible(SLOW);
  await page.reload();
  await unlock(page, PHRASE);
  await expect(page.getByRole('alert')).toHaveText('Phrase de verrouillage incorrecte.', SLOW);
  await unlock(page, OTHER);
  await expect(notes(page)).toHaveValue(NOTE, SLOW);

  await openSettings(page);
  await button(page, 'Retirer le verrouillage').click();
  await page.getByLabel('Phrase actuelle').fill(OTHER);
  await button(page, 'Retirer').click();
  await expect(page.getByText('Verrouillage retiré.')).toBeVisible(SLOW);
  await page.reload();
  await expect(notes(page)).toHaveValue(NOTE);
});

test('phrase oubliée : efface après deux confirmations, puis repart d’un journal ouvert', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await enableLock(page);
  await page.evaluate(() => { localStorage.setItem('lunea.sauvegarde.date', '2026-01-05'); localStorage.setItem('lunea.verrou.delai', '5'); });
  await page.reload();
  await button(page, 'Phrase oubliée ?').click();
  await expect(page.getByText(/^Personne ne peut retrouver votre phrase/)).toBeVisible();
  // Back only closes this sub-screen.
  await expect.poll(() => depth(page)).toBe(1);
  await page.goBack();
  await expect(lockTitle(page)).toBeVisible();
  await button(page, 'Phrase oubliée ?').click();
  const erase = button(page, 'Effacer le journal');
  await expect(erase).toBeDisabled();
  await page.getByLabel('Pour continuer, écrivez EFFACER').fill('effacer');
  await erase.click();
  await dialog(page).getByRole('button', { name: 'Annuler' }).click();
  await expect(erase).toBeVisible();
  await erase.click();
  await dialog(page).getByRole('button', { name: 'Effacer définitivement' }).click();
  await expect(tab(page, 'Journal')).toBeVisible();
  await expect(notes(page)).toHaveValue('');
  expect(await page.evaluate(() => ['lunea.sauvegarde.date', 'lunea.verrou.delai'].map(key => localStorage.getItem(key)))).toEqual([null, null]);
  await openSettings(page);
  await expect(button(page, 'Activer le verrouillage')).toBeVisible();
});

test('journal illisible : propose la version précédente avant l’effacement', async ({ page }) => {
  await open(page);
  await save(page, 'première version');
  await save(page, 'seconde version');
  await damage(page, ['courant']);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Journal illisible' })).toBeVisible();
  await button(page, 'Récupérer la version précédente').click();
  await expect(dialog(page)).toContainText('Votre dernier enregistrement sera perdu');
  await dialog(page).getByRole('button', { name: 'Récupérer' }).click();
  await expect(notes(page)).toHaveValue('première version');

  await damage(page, ['courant', 'precedent']);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Journal illisible' })).toBeVisible();
  await expect(button(page, 'Récupérer la version précédente')).toHaveCount(0);
  await button(page, 'Effacer et repartir d’un journal vide').click();
  await page.getByLabel('Pour continuer, écrivez EFFACER').fill('EFFACER');
  await button(page, 'Effacer le journal').click();
  await dialog(page).getByRole('button', { name: 'Effacer définitivement' }).click();
  await expect(notes(page)).toHaveValue('');
});

test('verrouillé et abîmé : la récupération vient après la bonne phrase', async ({ page }) => {
  await open(page);
  await save(page, 'première version');
  await enableLock(page);
  await tab(page, 'Journal').click();
  await save(page, 'seconde version');
  await damage(page, ['courant']);
  await page.reload();
  await expect(lockTitle(page)).toBeVisible();
  await unlock(page);
  await button(page, 'Récupérer la version précédente').click(SLOW);
  await dialog(page).getByRole('button', { name: 'Récupérer' }).click();
  await expect(notes(page)).toHaveValue('première version');
});

test('stockage inaccessible ou plus récent : message et nouvel essai, jamais d’effacement', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await damage(page, ['courant'], 2);
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('version plus récente de Lunea');
  await expect(button(page, /Effacer|Récupérer/)).toHaveCount(0);
  await damage(page, ['courant'], 1);
  await button(page, 'Réessayer').click();
  await expect(notes(page)).toHaveValue(NOTE);

  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new DOMException('refus fictif', 'SecurityError'); }; });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Quittez la navigation privée');
  await expect(button(page, 'Réessayer')).toBeVisible();
  await expect(button(page, /Effacer|Récupérer/)).toHaveCount(0);
});

test('en arrière-plan : écran neutre, verrou selon le délai et brouillon conservé', async ({ page }) => {
  await open(page);
  await save(page, NOTE);
  await setHidden(page, true);
  await expect(tab(page, 'Journal')).toBeHidden();
  await setHidden(page, false);
  await expect(notes(page)).toHaveValue(NOTE);

  await enableLock(page);
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(lockTitle(page)).toBeVisible();
  // Nothing was unsaved: the journal has left the page, not only the screen.
  await expect(page.locator('[role=tab]')).toHaveCount(0);
  await unlock(page);
  await tab(page, 'Journal').click(SLOW);

  await write(page, 'brouillon fictif');
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(lockTitle(page)).toBeVisible();
  await expect(notes(page)).toBeHidden();
  await unlock(page);
  await expect(notes(page)).toHaveValue('brouillon fictif', SLOW);
  await button(page, /^Enregistrer/).click();
  await expect(dialog(page)).toContainText('Journal enregistré');
  // An open dialog must not float above the neutral screen.
  await setHidden(page, true);
  await expect(dialog(page)).toBeHidden();
  await setHidden(page, false);
  await unlock(page);
  await openSettings(page);
  await button(page, 'Après 1 min').click(SLOW);
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  await setHidden(page, true);
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 61_000; });
  await setHidden(page, false);
  await expect(lockTitle(page)).toBeVisible();
});

test('mode discret : couvre au démarrage et au retour', async ({ page }) => {
  await open(page);
  await openSettings(page);
  await page.getByRole('switch', { name: 'Mode discret' }).click();
  await expect(page.getByRole('switch', { name: 'Mode discret' })).toBeChecked();
  await page.reload();
  await button(page, 'Afficher').click();
  await expect(notes(page)).toBeVisible();
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(notes(page)).toBeHidden();
  await button(page, 'Afficher').click();
  await expect(notes(page)).toBeVisible();
});

test('verrou activé dans un onglet : l’autre se verrouille aussi', async ({ page, context }) => {
  await open(page);
  await save(page, NOTE);
  const other = await context.newPage();
  await open(other);
  await enableLock(page);
  await expect(lockTitle(other)).toBeVisible();
  await expect(other.locator('[role=tab]')).toHaveCount(0);
  await unlock(other);
  await expect(notes(other)).toHaveValue(NOTE, SLOW);
});
