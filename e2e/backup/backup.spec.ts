import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { simulateStandalone } from '../pwa/standalone';
import { test as base } from '../profile';

const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const phrase = 'phrase fictive longue 🌙';
const note = 'Note fictive de test';

/** Serves the export with the strict policy as a real header: a worker obeys the headers of its own script. */
const test = base.extend<object, { origin: string }>({
  origin: [async ({}, use, info) => {
    const upstream = info.project.use.baseURL!;
    const server = createServer(async (request, response) => {
      const source = await fetch(upstream + request.url);
      response.writeHead(source.status, { 'Content-Type': source.headers.get('content-type') ?? 'text/plain', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' });
      response.end(Buffer.from(await source.arrayBuffer()));
    });
    await new Promise<void>(resolve => server.listen(0, 'localhost', resolve));
    await use(`http://localhost:${(server.address() as AddressInfo).port}`);
    server.closeAllConnections();
    server.close();
  }, { scope: 'worker' }],
  baseURL: async ({ origin }, use) => use(origin),
});

// The offline copy would answer before the intercepted requests; e2e/pwa/offline.spec.ts covers it.
test.use({ serviceWorkers: 'block' });

const problems = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  await simulateStandalone(page);
  const seen: string[] = [];
  problems.set(page, seen);
  page.on('pageerror', error => seen.push(String(error)));
  page.on('console', message => { if (/Content.Security.Policy/i.test(message.text())) seen.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(problems.get(page)).toEqual([]); });

/** Real browsers differ on sharing, so each test states which behaviour it simulates. */
type Share = 'absent' | 'accepted' | 'cancelled' | 'refused';
async function simulateShare(page: Page, mode: Share) {
  await page.addInitScript(mode => {
    const state = window as unknown as { shared: string[]; activation: boolean[] };
    state.shared = []; state.activation = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: mode === 'absent' ? undefined : (data: ShareData) => !!data.files?.length });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: ShareData) => {
      state.activation.push(navigator.userActivation?.isActive ?? true);
      if (mode === 'cancelled') throw new DOMException('annulé', 'AbortError');
      if (mode === 'refused') throw new DOMException('refusé', 'NotAllowedError');
      state.shared.push(data.files![0].name, await data.files![0].text());
    } });
  }, mode);
}
// WebKit does not enumerate localStorage with a spread.
const stored = (page: Page) => page.evaluate(() => Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i)!, localStorage.getItem(localStorage.key(i)!)])));
async function openBackup(page: Page) {
  await page.goto('/app/');
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde', exact: true })).toBeVisible();
}
async function writeDay(page: Page) {
  await page.goto('/app/');
  await page.getByLabel(/^Notes/).first().fill(note);
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
}
async function prepare(page: Page) {
  await page.getByLabel('Phrase secrète (12 caractères minimum)').fill(phrase);
  await page.getByLabel('Confirmer la phrase secrète').fill(phrase);
  await page.getByRole('button', { name: 'Préparer le fichier chiffré' }).click();
  await expect(save(page)).toBeVisible({ timeout: 20_000 });
}
const save = (page: Page) => page.getByRole('button', { name: 'Enregistrer ou partager' });
const restore = (page: Page) => page.getByRole('button', { name: /^Choisir un (fichier \.lunea|autre fichier)$/ });
async function choose(page: Page, name: string, content: string | Buffer) {
  const chooser = page.waitForEvent('filechooser');
  await restore(page).click();
  await (await chooser).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
}
async function open(page: Page, name: string, secret: string) {
  await expect(page.getByText(`Fichier choisi : ${name}`)).toBeVisible();
  await page.getByLabel('Phrase secrète du fichier').fill(secret);
  await page.getByRole('button', { name: 'Ouvrir le fichier' }).click();
}
async function download(page: Page) {
  await simulateShare(page, 'absent');
  await writeDay(page);
  await prepare(page);
  const event = page.waitForEvent('download');
  await save(page).click();
  const file = await event, text = await readFile(await file.path(), 'utf8');
  // Playwright's WebKit loses what localStorage receives right after any download, even from a blank page.
  if (test.info().project.name === 'iphone') await page.waitForTimeout(1_000);
  return { name: file.suggestedFilename(), text };
}

test('exporte par téléchargement dans un worker, puis restaure', async ({ page }) => {
  const workers: string[] = [];
  page.on('worker', worker => workers.push(worker.url()));
  const file = await download(page);
  expect(file.name).toMatch(/^Lunea-\d{4}-\d{2}-\d{2}\.lunea$/);
  expect(file.text).not.toContain(note);
  expect(workers).toHaveLength(1);
  expect(new URL(workers[0]).pathname).toMatch(/^\/_expo\/static\/js\/web\/backup-[0-9a-f]+\.js$/);

  // Nothing claims that the file was kept, and no date is recorded, until the person says so.
  await expect(page.getByRole('alert')).toContainText('Vérifiez');
  await expect(page.getByText('Aucune sauvegarde confirmée sur cet appareil.')).toBeVisible();
  expect(await stored(page)).toEqual({});
  await page.getByRole('button', { name: 'J’ai vérifié, le fichier est bien là' }).click();
  await expect(page.getByText(/^Dernière sauvegarde confirmée : /)).toBeVisible();
  expect(await stored(page)).toEqual({ 'lunea.sauvegarde.date': file.name.slice(6, 16) });

  // The journal survives the reload, then is erased to prove the restoration.
  await openBackup(page);
  await expect(page.getByText(/^Dernière sauvegarde confirmée : /)).toBeVisible();
  await expect(page.getByText('Journées enregistrées sur cet appareil : 1.')).toBeVisible();
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Réglages/ }).click();
  await page.getByRole('button', { name: 'Effacer toutes les données' }).click();
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
  await expect(page.getByText('Journées enregistrées sur cet appareil : 0.')).toBeVisible();
  await choose(page, file.name, file.text);
  await open(page, file.name, 'mauvaise phrase secrète');
  await expect(page.getByRole('alert')).toHaveText('Phrase secrète incorrecte ou sauvegarde altérée.', { timeout: 20_000 });
  await open(page, file.name, phrase);
  await expect(page.getByText(/^1 ajouts|\n1 ajouts/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page.getByRole('alert')).toHaveText('Import terminé. Journées ajoutées : 1.');
  await expect(page.getByText('Journées enregistrées sur cet appareil : 1.')).toBeVisible();
  await page.getByRole('tab', { name: 'Journal' }).click();
  await expect(page.getByLabel(/^Notes/).first()).toHaveValue(note);
});

test('refuse un fichier tronqué, étranger ou trop gros', async ({ page }) => {
  const file = await download(page);
  const alert = page.getByRole('alert');
  await choose(page, 'tronque.lunea', file.text.slice(0, -40));
  await open(page, 'tronque.lunea', phrase);
  await expect(alert).toHaveText('Fichier de sauvegarde invalide.', { timeout: 20_000 });
  const cut = JSON.parse(file.text);
  cut.ciphertext = cut.ciphertext.slice(0, 400);
  await choose(page, 'chiffre-tronque.lunea', JSON.stringify(cut));
  await open(page, 'chiffre-tronque.lunea', phrase);
  await expect(alert).toHaveText('Phrase secrète incorrecte ou sauvegarde altérée.', { timeout: 20_000 });
  await choose(page, 'vide.lunea', '');
  await open(page, 'vide.lunea', phrase);
  await expect(alert).toHaveText('Fichier de sauvegarde invalide.', { timeout: 20_000 });

  await page.evaluate(() => { File.prototype.text = Blob.prototype.text = () => { throw new Error('lecture interdite'); }; });
  await choose(page, 'enorme.lunea', Buffer.alloc(16 * 1024 * 1024 + 1, 32));
  await expect(alert).toHaveText('Ce fichier est trop volumineux (16 Mo maximum).');
  await expect(page.getByRole('button', { name: 'Appliquer' })).toHaveCount(0);
});

test('reste utilisable après une sélection annulée, avec ou sans événement cancel', async ({ page }) => {
  await openBackup(page);
  const input = page.locator('input[type=file]');
  for (const announced of [true, false]) {
    const chooser = page.waitForEvent('filechooser');
    await restore(page).click();
    await chooser;
    await expect(input).toHaveCount(1);
    if (announced) await input.dispatchEvent('cancel');
    else await page.getByRole('heading', { name: 'Restaurer' }).click(); // Old Safari: the next touch is the only sign.
    await expect(input).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
  // Even with no other touch in between, the button itself opens a new picker.
  const ignored = page.waitForEvent('filechooser');
  await restore(page).click();
  await ignored;
  await choose(page, 'fictif.lunea', '{}');
  await expect(page.getByText('Fichier choisi : fictif.lunea')).toBeVisible();
});

test('partage le fichier dans un second geste', async ({ page }) => {
  await simulateShare(page, 'accepted');
  await writeDay(page);
  await prepare(page);
  expect(await page.evaluate(() => (window as any).shared)).toEqual([]);
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Vérifiez qu’il s’y trouve bien');
  const { shared, activation } = await page.evaluate(() => ({ shared: (window as any).shared, activation: (window as any).activation }));
  expect(shared[0]).toMatch(/\.lunea$/);
  expect(JSON.parse(shared[1]).header).toMatchObject({ magic: 'LUNEA', version: 1, ops: 3, memory: 67108864 });
  expect(activation).toEqual([true]);
});

test('garde le fichier prêt quand le partage est annulé', async ({ page }) => {
  await simulateShare(page, 'cancelled');
  await openBackup(page);
  await prepare(page);
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('Partage annulé');
  await expect(save(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /J’ai vérifié/ })).toHaveCount(0);
});

test('télécharge le fichier quand le navigateur refuse le partage', async ({ page }) => {
  await simulateShare(page, 'refused');
  await openBackup(page);
  await prepare(page);
  const event = page.waitForEvent('download');
  await save(page).click();
  expect((await event).suggestedFilename()).toMatch(/\.lunea$/);
  await expect(page.getByRole('alert')).toContainText('Téléchargement');
});

/** Longest interval during which the page could not run anything, while a backup is prepared. */
async function longestFreeze(page: Page) {
  await page.evaluate(() => {
    const state = window as unknown as { gap: number; probe: ReturnType<typeof setInterval> };
    let before = performance.now();
    state.gap = 0;
    state.probe = setInterval(() => { const now = performance.now(); state.gap = Math.max(state.gap, now - before); before = now; }, 5);
  });
  const start = Date.now();
  await prepare(page);
  return page.evaluate(total => { const state = window as any; clearInterval(state.probe); return { gap: Math.round(state.gap), total }; }, Date.now() - start);
}

test('laisse l’interface réactive pendant la dérivation', async ({ page }) => {
  await openBackup(page);
  // Direct use of the worker, as the vault will do through deriveKey, checked against the v1 reference key.
  const [script] = await page.evaluate(async () => {
    const source = await (await fetch(document.querySelector<HTMLScriptElement>('script[src]')!.src)).text();
    return source.match(/\/_expo\/static\/js\/web\/backup-[0-9a-f]+\.js/)!;
  });
  const derived = await page.evaluate(url => new Promise<{ key: string; ms: number; gap: number }>((resolve, reject) => {
    const worker = new Worker(url);
    let start = 0, before = 0, gap = 0;
    const probe = setInterval(() => { const now = performance.now(); if (before) gap = Math.max(gap, now - before); before = now; }, 5);
    worker.onerror = () => reject(new Error('worker'));
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') {
        start = performance.now();
        worker.postMessage({ op: 'derive', password: new TextEncoder().encode('phrase café longue 🌙'), salt: Uint8Array.from({ length: 16 }, (_, i) => i * 7 + 16) });
      } else {
        clearInterval(probe); worker.terminate();
        resolve({ key: Array.from(data.result as Uint8Array, b => b.toString(16).padStart(2, '0')).join(''), ms: Math.round(performance.now() - start), gap: Math.round(gap) });
      }
    };
  }), script);
  expect(derived.key).toBe('b99a3b5ae68458626c9699cae8a044a624e19d904a6b904483dab4009e4d6c2c');
  const freeze = await longestFreeze(page);
  test.info().annotations.push({ type: 'mesure', description: JSON.stringify({ derived: { ms: derived.ms, gap: derived.gap }, freeze }) });
  console.log(test.info().project.name, 'worker', JSON.stringify({ ms: derived.ms, gap: derived.gap, freeze }));
  expect(freeze.gap).toBeLessThan(derived.ms / 2);
});

test('se replie sur le fil principal si le worker est introuvable', async ({ page }) => {
  let blocked = 0;
  await page.route(/\/backup-[0-9a-f]+\.js$/, route => { blocked += 1; return route.fulfill({ status: 404 }); });
  await openBackup(page);
  const freeze = await longestFreeze(page);
  console.log(test.info().project.name, 'repli', JSON.stringify(freeze));
  expect(blocked).toBe(1);
  await expect(save(page)).toBeVisible();
});

test('importe toujours un tableur CSV', async ({ page }) => {
  await openBackup(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choisir un fichier CSV ou JSON' }).click();
  await (await chooser).setFiles({ name: 'fictif.csv', mimeType: 'text/csv', buffer: Buffer.from('date;flux;notes\n2026-01-05;moyen;fictif\n2026-01-06;léger;\n') });
  await expect(page.getByText('Fichier lu (colonnes courantes)')).toBeVisible();
  await page.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page.getByRole('alert')).toHaveText('Import terminé. Journées ajoutées : 2.');
});
