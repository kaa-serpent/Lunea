import { expect, test } from '@playwright/test';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

for (const width of [360, 390, 1280]) test(`présentation sans débordement à ${width} px`, async ({ page }) => {
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(String(error)));
  await page.setViewportSize({ width, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const name of ['iPhone', 'Android', 'Ordinateur']) {
    await page.getByRole('button', { name, exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  for (const picture of await page.locator('img').all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test('ne charge ni l’application ni un site tiers', async ({ page, baseURL }) => {
  const urls: string[] = [];
  page.on('request', request => urls.push(request.url()));
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(urls.filter(url => !url.startsWith(baseURL!) || url.includes('/_expo/'))).toEqual([]);
});

test('ouvre le guide de l’appareil utilisé', async ({ page }, { project }) => {
  await page.goto('/');
  await expect(page.locator('[data-guide]:visible')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: project.name === 'iphone' ? 'Sur iPhone et iPad' : 'Sur Android' })).toBeVisible();
});

test('montre tous les guides sans JavaScript', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto(baseURL!);
  await expect(page.locator('[data-guide]:visible')).toHaveCount(3);
  await page.context().close();
});

test('fait sortir du navigateur intégré d’Instagram', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ userAgent: `${iphone} Mobile/15E148 Instagram 400.0.0.0` })).newPage();
  await page.goto(baseURL!);
  await expect(page.getByRole('heading', { name: 'Ouvrez d’abord cette page dans Safari' })).toBeVisible();
  await expect(page.locator('[data-guide]:visible')).toHaveCount(0);
  await page.context().close();
});

test('utilise l’invitation d’Android quand elle existe', async ({ page }, { project }) => {
  test.skip(project.name !== 'android');
  await page.goto('/');
  await expect(page.locator('#prompt')).toBeHidden();
  // The browser never offers a real installation in this environment: the event is simulated.
  await page.evaluate(() => {
    dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { document.body.dataset.prompted = 'oui'; }, userChoice: Promise.resolve({ outcome: 'accepted' }),
    }));
  });
  await page.locator('#install').click();
  await expect(page.locator('body')).toHaveAttribute('data-prompted', 'oui');
  await page.evaluate(() => { dispatchEvent(new Event('appinstalled')); });
  await expect(page.getByRole('status')).toContainText('Lunea est installée');
});

test('manifeste et icônes', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ start_url: '/app/', scope: '/', display: 'standalone', lang: 'fr' });
  expect(manifest.icons.map((icon: { sizes: string; purpose: string }) => `${icon.sizes} ${icon.purpose}`))
    .toEqual(['192x192 any', '512x512 any', '192x192 maskable', '512x512 maskable']);
  for (const { src } of [...manifest.icons, ...manifest.screenshots]) expect((await request.get(src)).status(), src).toBe(200);
});
