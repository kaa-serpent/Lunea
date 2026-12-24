import type { BrowserContext, Page } from '@playwright/test';
import { button, dialog, expect, notes, open, save, setHidden, tab, test, write } from './helpers';

const conflict = (page: Page) => page.getByText('Cette journée a changé dans une autre fenêtre');
async function twoTabs(page: Page, context: BrowserContext) {
  await open(page);
  await save(page, 'version initiale');
  const other = await context.newPage();
  await open(other);
  await expect(notes(other)).toHaveValue('version initiale');
  return other;
}

test('sans brouillon, suit la version enregistrée ailleurs', async ({ page, context }) => {
  const other = await twoTabs(page, context);
  await save(other, 'version B');
  await expect(notes(page)).toHaveValue('version B');
  await save(page, 'version A');
  await expect(notes(other)).toHaveValue('version A');
});

test('un brouillon n’est ni écrasé ni écrasant : garder sa saisie', async ({ page, context }) => {
  const other = await twoTabs(page, context);
  await write(page, 'mon brouillon');
  await save(other, 'version B');
  await expect(conflict(page)).toBeVisible();
  await expect(page.getByText('Différences avec votre saisie : notes.')).toBeVisible();
  await expect(notes(page)).toHaveValue('mon brouillon');
  await expect(button(page, /^Enregistrer/)).toHaveCount(0);
  await button(page, 'Garder ma saisie').click();
  await button(page, /^Enregistrer/).click();
  await expect(dialog(page)).toContainText('Journal enregistré');
  await expect(notes(other)).toHaveValue('mon brouillon');
});

test('un brouillon n’est ni écrasé ni écrasant : prendre l’autre version', async ({ page, context }) => {
  const other = await twoTabs(page, context);
  await write(page, 'mon brouillon');
  await save(other, 'version B');
  await button(page, 'Prendre la version enregistrée').click();
  await expect(notes(page)).toHaveValue('version B');
  await expect(conflict(page)).toBeHidden();
});

test('sans aucun avertissement du navigateur, l’enregistrement et le retour vérifient quand même', async ({ page, context }) => {
  await context.addInitScript(() => { BroadcastChannel.prototype.postMessage = () => {}; });
  const other = await twoTabs(page, context);
  await write(page, 'mon brouillon');
  await save(other, 'version B');
  await expect(conflict(page)).toBeHidden();
  await button(page, /^Enregistrer/).click();
  await expect(conflict(page)).toBeVisible();
  await expect(dialog(page)).toBeHidden();
  await expect(notes(other)).toHaveValue('version B');
  await button(page, 'Prendre la version enregistrée').click();

  await save(other, 'version C');
  await expect(notes(page)).toHaveValue('version B');
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(notes(page)).toHaveValue('version C');
});

test('une journée supprimée ailleurs laisse le choix de garder la saisie', async ({ page, context }) => {
  const other = await twoTabs(page, context);
  await write(page, 'mon brouillon');
  await button(other, 'Supprimer cette journée').click();
  await button(other, 'Supprimer').click();
  await expect(page.getByText('Cette journée a été supprimée dans une autre fenêtre')).toBeVisible();
  await button(page, 'Garder ma saisie').click();
  await button(page, /^Enregistrer/).click();
  await expect(dialog(page)).toContainText('Journal enregistré');
  await expect(notes(other)).toHaveValue('mon brouillon');
  await expect(tab(other, 'Journal')).toBeVisible();
});
