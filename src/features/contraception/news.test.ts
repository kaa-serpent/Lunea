import { afterEach, expect, it, vi } from 'vitest';
import { collect, parseFeed, readArchive } from './news';
import { methods, normalize, pills } from './catalog';

const item = (title: string, link = 'https://ansm.sante.fr/actualites/test') =>
  '<item><title><![CDATA[' + title + ']]></title><link>' + link +
  '</link><pubDate>Mon, 14 Dec 2026 16:00:06 +0100</pubDate></item>';
const feed = (items = '') => '<rss version="2.0"><channel><title>ANSM</title>' + items + '</channel></rss>';
const answer = (xml: string, type = 'application/xml; charset=utf-8', status = 200) => new Response(xml, { status, headers: { 'Content-Type': type } });
const online = async () => ({ isConnected: true, isInternetReachable: true });
const empty = { articles: [] };
afterEach(() => { vi.unstubAllGlobals(); });

it('reconnaît les marques et les accents, refuse les liens externes et les flux invalides', () => {
  const xml = feed(item('Grippe') + item('Optimizette') + item('Stérilet', 'https://ansm.sante.fr.example.org/a'));
  expect(parseFeed(xml, 'Sécurité')).toEqual([expect.objectContaining({ title: 'Optimizette', date: Date.UTC(2026, 11, 14, 15, 0, 6) })]);
  expect(parseFeed(feed(), 'Actualité')).toEqual([]);
  expect(() => parseFeed('<html/>', '')).toThrow();
  expect(() => parseFeed('<!DOCTYPE rss>' + feed(), '')).toThrow();
  expect(readArchive('{"articles":[{"url":"file:///test"}]}')).toEqual(empty);
});

it('ne lance aucune requête hors ligne ou après fermeture pendant le contrôle réseau', async () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  const controller = new AbortController();
  expect(await collect(empty, controller.signal, async () => ({ isConnected: true, isInternetReachable: false }))).toBeNull();
  const result = collect(empty, controller.signal, online);
  controller.abort();
  expect(await result).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('annule les trois flux en vol et ignore les résultats tardifs', async () => {
  const controller = new AbortController();
  const request = vi.fn(async () => answer(feed()));
  vi.stubGlobal('fetch', request);
  const result = collect(empty, controller.signal, online);
  await Promise.resolve();
  controller.abort();
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.map(call => (call as unknown[])[0])).toEqual(['/api/ansm/informations_securite', '/api/ansm/disponibilite_produits_sante', '/api/ansm/actualites']);
  expect(request).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ signal: controller.signal, credentials: 'omit' }));
  expect(await result).toBeNull();
});

it('fusionne les doublons, conserve l’historique et distingue une synchronisation partielle', async () => {
  const request = vi.fn(async () => answer(feed(item('Alerte contraception'))));
  vi.stubGlobal('fetch', request);
  const signal = new AbortController().signal;
  const first = await collect(empty, signal, online);
  expect(first?.archive.articles).toHaveLength(1);
  expect(first?.archive.updated).toBeTypeOf('number');
  request.mockImplementation(async () => answer(feed())).mockRejectedValueOnce(Error());
  const partial = await collect(first!.archive, signal, online);
  expect(partial).toEqual({ partial: true, archive: first!.archive });
  request.mockRejectedValue(Error());
  await expect(collect(first!.archive, signal, online)).rejects.toThrow();
});

it.each([['page HTML', () => answer('<!doctype html><title>Lunea</title>', 'text/html')], ['HTML annoncé comme XML', () => answer('<html><body/></html>')],
  ['flux sans type XML', () => answer(feed(), 'text/plain')], ['404', () => answer(feed(), 'application/xml', 404)], ['503', () => answer('', 'text/plain', 503)]])('refuse une réponse inattendue du relais : %s', async (_name, response) => {
  vi.stubGlobal('fetch', vi.fn(async () => response()));
  await expect(collect(empty, new AbortController().signal, online)).rejects.toThrow('Flux indisponibles');
});

it('associe chaque spécialité à sa notice et conserve des taux cohérents', () => {
  expect(new Set(pills.map(p => p.url)).size).toBe(pills.length);
  expect(normalize('Désogestrel')).toBe('desogestrel');
  for (const m of methods) {
    expect(m.usual).toBeLessThanOrEqual(m.perfect);
    expect(m.perfect).toBeLessThanOrEqual(100);
  }
});
