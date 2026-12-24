import { expect, test as base, type Page } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { appendFileSync, cpSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simulateStandalone } from './standalone';

/** A private copy of the site, so that a test can break it, stop it or publish another version. */
class Site {
  readonly folder = mkdtempSync(join(tmpdir(), 'lunea-'));
  origin = '';
  private server?: ChildProcess;
  constructor() { cpSync('dist', this.folder, { recursive: true }); }
  async start() {
    this.server = spawn(process.execPath, ['scripts/serve-dist.mjs', '0', this.folder]);
    const [port] = await once(this.server.stdout!, 'data');
    this.origin = `http://localhost:${String(port).trim()}`;
  }
  /** Cuts the network for the page and for its service worker alike. */
  async stop() {
    const server = this.server;
    this.server = undefined;
    if (server) { server.kill(); await once(server, 'exit'); }
  }
  /** Publishes a version whose page title changes, as a deployment would. */
  publish(title: string) {
    const page = join(this.folder, 'app/index.html');
    writeFileSync(page, readFileSync(page, 'utf8').replace(/<title>.*<\/title>/, `<title>${title}</title>`));
    execFileSync(process.execPath, ['scripts/build-pwa.mjs', '--sw', this.folder]);
  }
  async remove() { await this.stop(); rmSync(this.folder, { recursive: true }); }
}
const test = base.extend<{ site: Site }>({
  site: async ({ context }, use) => { await simulateStandalone(context); const site = new Site(); await site.start(); await use(site); await site.remove(); },
});

const journal = (page: Page) => page.getByRole('tab', { name: 'Journal' });
const controlled = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
const cacheNames = (page: Page) => page.evaluate(() => caches.keys());
async function open(page: Page, site: Site) {
  await page.goto(`${site.origin}/app/`);
  await expect(journal(page)).toBeVisible();
}
/** Marks the document: the mark disappears if the page reloads. */
const mark = (page: Page) => page.evaluate(() => { document.body.dataset.mark = 'oui'; });
const marked = (page: Page) => page.evaluate(() => document.body.dataset.mark === 'oui');
const lookForUpdate = (page: Page) => page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });

test('recharge toute l’application hors ligne après une visite', async ({ page, site }) => {
  await open(page, site);
  await mark(page);
  await controlled(page);
  expect(await marked(page), 'la première installation ne recharge pas la page').toBe(true);
  await site.stop();
  await page.reload();
  await expect(journal(page)).toBeVisible();
  for (const name of ['Calendrier', 'Analyses', 'Contraception', 'Plus']) await page.getByRole('tab', { name }).click();
  expect(await page.evaluate(async () => { await document.fonts.ready; return Array.from(document.fonts as unknown as Iterable<FontFace>, font => font.status); })).toContain('loaded');
  expect(await page.locator('img').evaluateAll(all => all.every(node => (node as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await page.goto(`${site.origin}/`);
  await expect(page).toHaveURL(`${site.origin}/app/`);
  await expect(journal(page)).toBeVisible();
});

test('passe à la version suivante seulement sur demande', async ({ page, site }) => {
  await open(page, site);
  await controlled(page);
  const [before] = await cacheNames(page);
  await mark(page);
  site.publish('Lunea N+1');
  await lookForUpdate(page);
  const apply = page.getByRole('button', { name: 'Mettre à jour' });
  await expect(apply).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await marked(page), 'aucun rechargement forcé').toBe(true);
  expect(await cacheNames(page)).toContain(before);

  // Still version N after a reload, until the person accepts.
  await page.reload();
  await expect(page).toHaveTitle('Lunea');
  await mark(page);
  await apply.click();
  await expect(page).toHaveTitle('Lunea N+1');
  await expect(journal(page)).toBeVisible();
  expect(await marked(page)).toBe(false);
  await expect.poll(async () => { const names = await cacheNames(page); return names.length === 1 && names[0] !== before; }).toBe(true);
  await expect(apply).toBeHidden();
});

test('ne recharge pas une autre fenêtre ouverte', async ({ page, site }) => {
  await open(page, site);
  await controlled(page);
  const other = await page.context().newPage();
  await open(other, site);
  await mark(other);
  site.publish('Lunea N+1');
  await lookForUpdate(page);
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page).toHaveTitle('Lunea N+1');
  await expect(other.getByText('Lunea a été mise à jour dans une autre fenêtre')).toBeVisible();
  expect(await marked(other)).toBe(true);
  await other.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(other).toHaveTitle('Lunea N+1');
});

test('reprend une première installation interrompue', async ({ page, site }) => {
  const fonts = join(site.folder, 'assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts');
  const file = join(fonts, readdirSync(fonts)[0]);
  renameSync(file, `${file}.absent`);
  await open(page, site);
  expect(await page.evaluate(async () => {
    const { installing } = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    return new Promise(resolve => {
      if (!installing) resolve('absent');
      else installing.onstatechange = () => resolve(installing.state);
    });
  })).toBe('redundant');
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false);
  renameSync(`${file}.absent`, file);
  await page.reload();
  await controlled(page);
  await site.stop();
  await page.reload();
  await expect(journal(page)).toBeVisible();
});

test('garde la version en place si la suivante est incohérente', async ({ page, site }) => {
  await open(page, site);
  await controlled(page);
  site.publish('Lunea N+1');
  // Deployment caught halfway: the page no longer matches the fingerprint announced by the worker.
  appendFileSync(join(site.folder, 'app/index.html'), '<!-- autre version -->');
  await lookForUpdate(page).catch(() => {});
  await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration())?.installing);
  await expect(page.getByRole('button', { name: 'Mettre à jour' })).toHaveCount(0);
  await site.stop();
  await page.reload();
  await expect(page).toHaveTitle('Lunea');
  await expect(journal(page)).toBeVisible();
});

test('aucune donnée du journal, erreur ou réponse d’API en cache', async ({ page, site }) => {
  await open(page, site);
  await controlled(page);
  const note = 'note-fictive-7421';
  await page.getByRole('textbox', { name: 'Notes et impact sur le quotidien' }).fill(note);
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.evaluate(() => Promise.all(['/api/health', '/assets/absent.png', '/app/?date=2026-12-14'].map(url => fetch(url))));
  const { urls, found, statuses } = await page.evaluate(async note => {
    const urls: string[] = [], statuses: number[] = [];
    let found = false;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const response = (await cache.match(request))!;
        urls.push(new URL(request.url).pathname + new URL(request.url).search);
        statuses.push(response.status);
        found ||= response.redirected || (await response.text()).includes(note);
      }
    }
    return { urls, found, statuses };
  }, note);
  expect(found).toBe(false);
  expect(new Set(statuses)).toEqual(new Set([200]));
  expect(urls.length).toBeGreaterThan(5);
  for (const url of urls) expect(url).toMatch(/^\/(app\/|manifest\.webmanifest|_expo\/static\/[^?]+|assets\/[^?]+)$/);
});

test('prépare une sauvegarde hors ligne après la première visite', async ({ page, site }) => {
  await open(page, site);
  await controlled(page);
  const scripts = readdirSync(join(site.folder, '_expo/static/js/web')).filter(name => name.startsWith('backup-'));
  expect(scripts).toHaveLength(1);
  await site.stop();
  await page.reload();
  await journal(page).waitFor();
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name: /Sauvegardes/ }).click();
  await page.getByLabel('Phrase secrète (12 caractères minimum)').fill('phrase fictive longue');
  await page.getByLabel('Confirmer la phrase secrète').fill('phrase fictive longue');
  const worker = page.waitForEvent('worker');
  await page.getByRole('button', { name: 'Préparer le fichier chiffré' }).click();
  expect((await worker).url()).toContain(scripts[0]);
  await expect(page.getByRole('button', { name: 'Enregistrer ou partager' })).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(async name => !!await caches.match(`/_expo/static/js/web/${name}`), scripts[0])).toBe(true);
});
