import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { test as base } from '../profile';

/** Answer of the relay. Given by the server: WebKit does not let tests intercept a page that a service worker controls. */
export const relay = { asked: [] as string[], type: 'text/plain', body: '' };

/** Serves the export with the policy of the real hosting, and fails on any page error or policy violation. */
export const test = base.extend<{ problems: void }, { origin: string }>({
  origin: [async ({}, use, info) => {
    const policy = /Content-Security-Policy "([^"]+)"/.exec(await readFile('deploy/image/entetes.conf', 'utf8'))![1];
    const upstream = info.project.use.baseURL!;
    const server = createServer(async (request, response) => {
      if (request.url!.startsWith('/api/ansm/')) {
        relay.asked.push(request.url!);
        response.writeHead(200, { 'Content-Type': relay.type }).end(relay.body);
        return;
      }
      // The upstream server may close an idle connection just as it is reused.
      const source = await fetch(upstream + request.url).catch(() => fetch(upstream + request.url));
      response.writeHead(source.status, { 'Content-Type': source.headers.get('content-type') ?? 'text/plain', 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff' });
      response.end(Buffer.from(await source.arrayBuffer()));
    });
    await new Promise<void>(resolve => server.listen(0, 'localhost', resolve));
    await use(`http://localhost:${(server.address() as AddressInfo).port}`);
    server.closeAllConnections();
    server.close();
  }, { scope: 'worker' }],
  baseURL: async ({ origin }, use) => use(origin),
  problems: [async ({ page }, use) => {
    const seen: string[] = [];
    page.on('pageerror', error => seen.push(String(error)));
    page.on('console', message => { if (/Content.Security.Policy/i.test(message.text())) seen.push(message.text()); });
    // The journal only opens in the installed application on an iPhone.
    await page.addInitScript(() => {
      if ('standalone' in Navigator.prototype) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    });
    await use();
    expect(seen).toEqual([]);
  }, { auto: true }],
});

export async function openTool(page: Page, name: RegExp) {
  await page.getByRole('tab', { name: 'Plus' }).click();
  await page.getByRole('button', { name }).click();
}
/** Forces the download path: real browsers differ on sharing. */
export const withoutSharing = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }));
