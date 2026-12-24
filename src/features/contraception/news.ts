import { XMLParser } from 'fast-xml-parser';
import { normalize, pills } from './catalog';

export const feeds = {
  informations_securite: 'Sécurité',
  disponibilite_produits_sante: 'Disponibilité',
  actualites: 'Actualité',
};
export type Article = { title: string; url: string; date: number; category: string };
export type Archive = { articles: Article[]; updated?: number };

const keywords = /contracep|pilule|sterilet|\bdiu\b|intra[- ]uterin|anneau vaginal|implant sous.cutane|progestatif|desogestrel|levonorgestrel|drospirenone|ethinylestradiol|ulipristal|nexplanon|mirena|kyleena|jaydess|norlevo|ellaone/;
const names = pills.map(pill => normalize(pill.name));
const trusted = (url: string) => /^https:\/\/ansm\.sante\.fr\/[^\s\\]+$/.test(url);
const parser = new XMLParser({ parseTagValue: false, ignoreAttributes: true, isArray: name => name === 'item' });

export function parseFeed(xml: string, category: string): Article[] {
  if (xml.length > 1_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Flux invalide');
  const channel = parser.parse(xml, true)?.rss?.channel;
  if (typeof channel?.title !== 'string') throw Error('Flux absent');
  const results: Article[] = [];
  for (const item of channel.item ?? []) {
    const { title, link, description, pubDate } = item;
    if (typeof title !== 'string' || typeof link !== 'string' || !trusted(link)) continue;
    const terms = normalize([title, description, link].join(' '));
    if (!keywords.test(terms) && !names.some(name => terms.includes(name))) continue;
    const date = Date.parse(pubDate);
    if (Number.isFinite(date)) results.push({ title: title.slice(0, 350), url: link, date, category });
  }
  return results;
}

export function readArchive(raw: string | null): Archive {
  const data = JSON.parse(raw ?? '{}');
  return {
    updated: Number.isFinite(data?.updated) ? data.updated : undefined,
    articles: Array.isArray(data?.articles) ? data.articles.filter((a: Article) =>
      typeof a?.title === 'string' && typeof a.category === 'string' && Number.isFinite(a.date)
      && typeof a.url === 'string' && trusted(a.url)) : [],
  };
}

export async function collect(archive: Archive, signal: AbortSignal, network: () => Promise<{
  isConnected?: boolean; isInternetReachable?: boolean;
}>) {
  const state = await network();
  if (signal.aborted || !state.isConnected || !state.isInternetReachable) return null;
  const responses = await Promise.allSettled(Object.entries(feeds).map(async ([path, category]) => {
    // Relayed by Lunea's own server: the ANSM allows no direct reading, and does not see the person's address.
    const res = await fetch('/api/ansm/' + path, { signal, credentials: 'omit', redirect: 'error' });
    if (!res.ok || !/\bxml\b/i.test(res.headers.get('Content-Type') ?? '')) throw Error('Relais indisponible');
    return parseFeed(await res.text(), category);
  }));
  if (signal.aborted) return null;
  const successes = responses.filter(r => r.status === 'fulfilled');
  if (!successes.length) throw Error('Flux indisponibles');
  const partial = successes.length !== responses.length;
  const byUrl = new Map(archive.articles.map(a => [a.url, a]));
  for (const result of successes) for (const item of result.value) byUrl.set(item.url, item);
  const articles = [...byUrl.values()].sort((a, b) => b.date - a.date).slice(0, 100);
  return { partial, archive: { articles, updated: partial ? archive.updated : Date.now() } };
}
