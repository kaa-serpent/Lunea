import { expect, type BrowserContext, type Page } from '@playwright/test';
import { openTool, test } from './site';

/**
 * These tests call the handler themselves. They prove what it does once woken up, not that Chrome on a real
 * Android phone wakes it up: that depends on the installation and on how often the person uses Lunea.
 */
type Records = Record<'echeances' | 'notifiees', { at: number; text?: string }[]>;
const read = (page: Page) => page.evaluate(() => new Promise<Records>((resolve, reject) => {
  const open = indexedDB.open('lunea-rappels');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const names = ['echeances', 'notifiees'], transaction = open.result.transaction(names), requests = names.map(name => transaction.objectStore(name).getAll());
    transaction.oncomplete = () => { open.result.close(); resolve(Object.fromEntries(names.map((name, i) => [name, requests[i].result])) as Records); };
  };
}));
const write = (page: Page, records: { at: number; text: string }[]) => page.evaluate(records => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('lunea-rappels', 1);
  open.onupgradeneeded = () => { for (const name of ['echeances', 'notifiees']) open.result.createObjectStore(name, { keyPath: 'at' }); };
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const transaction = open.result.transaction('echeances', 'readwrite');
    transaction.objectStore('echeances').clear();
    for (const record of records) transaction.objectStore('echeances').put(record);
    transaction.oncomplete = () => { open.result.close(); resolve(); };
  };
}), records);

test.describe('gestionnaire dans un worker simulé', () => {
  test.beforeEach(async ({ context, page }) => {
    await context.route('**/faux-worker.js', route => route.fulfill({ contentType: 'text/javascript', body: `
      let shown = [], opened = [], focused = 0, windows = [], permission = 'granted', failing = false;
      const opens = [], original = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, version) { opens.push(name); return original.call(this, name, version); };
      Object.defineProperty(self, 'Notification', { value: { get permission() { return permission; } } });
      self.registration = { async showNotification(title, options) { if (failing) throw new Error('refus'); shown.push([title, options.tag]); } };
      self.clients = { async matchAll() { return windows.map(item => ({ ...item, async focus() { focused++; } })); }, async openWindow(url) { opened.push(url); } };
      importScripts('/sw-reminders.js');
      self.onmessage = async ({ data }) => {
        shown = []; opened = []; focused = 0;
        ({ windows = [], permission = 'granted', failing = false } = data);
        const event = new Event(data.type), waits = [];
        Object.assign(event, { tag: data.tag, notification: { tag: data.tag, close() {} }, waitUntil: job => waits.push(job) });
        self.dispatchEvent(event);
        await Promise.all(waits);
        postMessage({ shown, opened, focused, opens });
      };` }));
    await page.goto('/app/');
    await page.evaluate(() => { Object.assign(window, { fake: new Worker('/faux-worker.js') }); });
  });
  const send = (page: Page, data: object) => page.evaluate(data => new Promise<{ shown: [string, string][]; opened: string[]; focused: number; opens: string[] }>((resolve, reject) => {
    const { fake } = window as unknown as { fake: Worker };
    fake.onmessage = event => resolve(event.data);
    fake.onerror = event => reject(new Error(event.message));
    fake.postMessage(data);
  }), data);
  const sync = { type: 'periodicsync', tag: 'lunea-rappels' };

  test('affiche les échéances récentes une seule fois, sans toucher au journal', async ({ page }) => {
    expect((await send(page, sync)).shown).toEqual([]);
    expect(await page.evaluate(async () => (await indexedDB.databases()).map(item => item.name))).not.toContain('lunea-rappels');
    const now = Date.now(), hour = 3_600_000;
    await write(page, [{ at: now - 30 * hour, text: 'trop ancien' }, { at: now - 2 * hour, text: 'Vous avez un rappel.' }, { at: now + hour, text: 'à venir' }]);
    for (const quiet of [{ ...sync, tag: 'autre' }, { ...sync, permission: 'denied' }, { ...sync, windows: [{ url: 'http://localhost/app/', visibilityState: 'visible' }] }])
      expect((await send(page, quiet)).shown).toEqual([]);
    const result = await send(page, { ...sync, windows: [{ url: 'http://localhost/app/', visibilityState: 'hidden' }] });
    expect(result.shown).toEqual([['Vous avez un rappel.', `lunea-rappels-${now - 2 * hour}`]]);
    expect(new Set(result.opens)).toEqual(new Set(['lunea-rappels']));
    expect((await send(page, sync)).shown).toEqual([]);
    expect(await read(page)).toEqual({ echeances: [{ at: now + hour, text: 'à venir' }], notifiees: [{ at: now - 2 * hour }] });
  });
  test('laisse à la page un rappel que le système refuse d’afficher', async ({ page }) => {
    await write(page, [{ at: Date.now() - 1000, text: 'Vous avez un rappel.' }]);
    await send(page, { ...sync, failing: true });
    expect(await read(page)).toEqual({ echeances: [], notifiees: [] });
  });
  test('ouvre l’app, ou revient à sa fenêtre', async ({ page }) => {
    const click = { type: 'notificationclick', tag: 'lunea-rappels-1' };
    expect(await send(page, { ...click, windows: [{ url: 'http://localhost/' }] })).toMatchObject({ opened: ['/app/'], focused: 0 });
    expect(await send(page, { ...click, windows: [{ url: 'http://localhost/app/' }] })).toMatchObject({ opened: [], focused: 1 });
  });
});

test.describe('service worker réel de Chromium', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Seul Chromium propose la synchronisation périodique.');
  // The light headless build that Playwright uses by default has neither notifications nor periodic sync.
  const real = test.extend({
    context: async ({ playwright, baseURL, locale, timezoneId }, use) => {
      const context = await playwright.chromium.launchPersistentContext('', { channel: 'chromium', baseURL, locale, timezoneId });
      try { await use(context); } finally { await context.close(); }
    },
    page: async ({ context }, use) => use(await context.newPage()),
  });
  /** The offline worker once the build has one, otherwise the reminders file alone. */
  async function install(context: BrowserContext, page: Page, permissions: ('notifications' | 'periodicBackgroundSync')[]) {
    await page.goto('/app/');
    // The permissions last as long as this session, so it belongs to the blank page that stays open.
    const session = await context.newCDPSession(context.pages()[0]);
    await session.send('Browser.grantPermissions', { origin: new URL(page.url()).origin, permissions });
    await page.evaluate(async () => {
      const full = /javascript/.test((await fetch('/sw.js')).headers.get('Content-Type') ?? '');
      await navigator.serviceWorker.register(full ? '/sw.js' : '/sw-reminders.js', { scope: '/', updateViaCache: 'none' });
      await navigator.serviceWorker.ready;
    });
    await openTool(page, /Réglages/);
    await page.getByRole('switch', { name: 'Rappel quotidien' }).click();
    await expect(page.getByRole('switch', { name: 'Rappel quotidien' })).toBeChecked();
    await expect(page.getByText(/peut arriver avec plusieurs heures de retard ou ne pas arriver du tout/)).toBeVisible();
    await page.getByRole('button', { name: 'Essayer les notifications' }).click();
  }

  real('explique le refus du navigateur et garde le rappel actif', async ({ context, page }) => {
    await install(context, page, ['notifications']);
    await expect(page.getByRole('alertdialog')).toContainText('Vos rappels s’afficheront à l’ouverture de Lunea.');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('switch', { name: 'Rappel quotidien' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Essayer les notifications' })).toBeVisible();
    expect(await page.evaluate(async () => (await indexedDB.databases()).map(item => item.name))).not.toContain('lunea-rappels');
  });

  real('programme, notifie sans doublon avec la page, puis vide tout', async ({ context, page }) => {
    await install(context, page, ['notifications', 'periodicBackgroundSync']);
    await expect(page.getByRole('button', { name: 'Arrêter les notifications' })).toBeVisible();
    await expect.poll(async () => (await read(page)).echeances.length).toBeGreaterThanOrEqual(29);
    expect((await read(page)).echeances.every(item => /^Rappel personnel prévu le .+ à 20:00\.$/.test(item.text!))).toBe(true);

    // The application is closed and one of its reminders has just passed: Chromium itself sends the event to the worker.
    const now = Date.now(), at = now - 60_000, minute = new Date(at);
    await page.getByLabel('Heure du rappel', { exact: true }).fill(minute.toLocaleTimeString('fr-FR', { hour: '2-digit', timeZone: 'Europe/Paris' }).replace(/\D/g, ''));
    await page.getByLabel('Minutes du rappel').fill(minute.toLocaleTimeString('en-GB', { minute: '2-digit', timeZone: 'Europe/Paris' }).padStart(2, '0'));
    await page.getByRole('button', { name: 'Enregistrer l’heure du rappel' }).click();
    const exact = Math.floor(at / 60_000) * 60_000;
    await expect.poll(async () => (await read(page)).echeances.some(item => item.at === exact + 86_400_000)).toBe(true);
    await write(page, [{ at: exact, text: 'Vous avez un rappel.' }]);
    // As if the application had last been opened two hours ago.
    const origin = new URL(page.url()).origin;
    await page.evaluate(since => localStorage.setItem('lunea.rappels.vus', String(since)), now - 7_200_000);
    const probe = await context.newPage();
    await probe.goto('about:blank');
    const worker = context.serviceWorkers()[0];
    await page.close();
    // The browser removes the window a little later; until then the worker rightly stays quiet.
    await expect.poll(() => worker.evaluate(async () => (await (self as unknown as { clients: { matchAll(options: object): Promise<unknown[]> } }).clients.matchAll({ type: 'window', includeUncontrolled: true })).length)).toBe(0);
    const session = await context.newCDPSession(probe);
    const registration = new Promise<string>(resolve => session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const found = registrations.find(item => item.scopeURL.startsWith(origin)); if (found) resolve(found.registrationId);
    }));
    await session.send('ServiceWorker.enable');
    const titles = () => worker.evaluate(async () => (await (self as unknown as { registration: ServiceWorkerRegistration }).registration.getNotifications()).map(item => item.title));
    // Chromium's own list may briefly miss a notification that was just displayed: record what the browser accepted.
    await worker.evaluate(() => {
      const scope = self as unknown as { registration: ServiceWorkerRegistration; displayed: string[] }, show = scope.registration.showNotification;
      scope.displayed = [];
      scope.registration.showNotification = async (...args) => { await show.apply(scope.registration, args); scope.displayed.push(args[0]); };
    });
    await session.send('ServiceWorker.dispatchPeriodicSyncEvent', { origin, registrationId: await registration, tag: 'lunea-rappels' });
    await expect.poll(() => worker.evaluate(() => (self as unknown as { displayed: string[] }).displayed)).toEqual(['Vous avez un rappel.']);

    await probe.goto(origin + '/app/');
    await expect.poll(async () => (await read(probe)).echeances.length).toBeGreaterThanOrEqual(29);
    expect((await read(probe)).notifiees).toEqual([]);
    await expect(probe.getByText(/rappel personnel|vous avez un rappel/i)).toHaveCount(0);
    await openTool(probe, /Réglages/);
    await probe.getByRole('button', { name: 'Arrêter les notifications' }).click();
    await expect(probe.getByRole('button', { name: 'Essayer les notifications' })).toBeVisible();
    expect(await probe.evaluate(async () => (await indexedDB.databases()).map(item => item.name))).not.toContain('lunea-rappels');
    expect(await titles()).toEqual([]);
  });
});
