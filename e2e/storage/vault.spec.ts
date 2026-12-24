import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { simulateStandalone } from '../pwa/standalone';
import type { Coffre } from './page';

// Seen by the functions given to page.evaluate, which run in the browser.
declare const coffre: Coffre;
declare global { interface Window { depot: Awaited<ReturnType<Coffre['vault']['open']>>; signal: number; apercu: unknown; bloque: IDBDatabase } }

const PHRASE = 'phrase fictive été', OTHER = 'autre phrase fictive';
const NOTE = 'MARQUEUR-FICTIF-7319';

// The page is assembled in memory and served by interception: nothing reaches dist/.
let script: Promise<string> | undefined;
const bundle = () => script ??= build({
  entryPoints: [join(__dirname, 'page.ts')], bundle: true, write: false, format: 'iife', platform: 'browser', logLevel: 'error',
}).then(result => result.outputFiles[0].text);

async function prepare(context: BrowserContext) {
  const body = await bundle();
  await context.route('**/essai-coffre/**', route => route.request().url().endsWith('.js')
    ? route.fulfill({ contentType: 'text/javascript; charset=utf-8', body })
    : route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Essai</title><script src="page.js"></script>' }));
}
async function visit(context: BrowserContext, origin: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${origin}/essai-coffre/`);
  return page;
}
const test = base.extend<{ ouvrir: () => Promise<Page> }>({
  ouvrir: async ({ context, baseURL }, use) => { await prepare(context); await use(() => visit(context, baseURL!)); },
});
const notes = (page: Page) => page.evaluate(() => coffre.notes());
const state = (page: Page) => page.evaluate(() => coffre.vault.state());
const save = (page: Page, date: string, text = '') => page.evaluate(([d, t]) => coffre.save(d, t), [date, text]);
const enable = (page: Page, phrase = PHRASE) => page.evaluate(p => coffre.outcome(coffre.vault.enableLock(p)), phrase);
const unlock = (page: Page, phrase = PHRASE) => page.evaluate(p => coffre.outcome(coffre.vault.unlock(p)), phrase);
const dump = (page: Page) => page.evaluate(() => coffre.dump());
/** On Linux, WebKit keeps running a page stuck in a loop after it is closed: its transaction never ends. */
const frozenPageSurvives = (browserName: string) => browserName === 'webkit' && process.platform === 'linux';

test('part d’un coffre vide puis persiste après rechargement et dans un autre onglet', async ({ ouvrir }) => {
  const page = await ouvrir();
  expect(await state(page)).toBe('empty');
  expect(await notes(page)).toEqual([]);
  expect(await state(page)).toBe('empty');
  await save(page, '2026-01-01', NOTE);
  expect(await state(page)).toBe('open');
  await page.reload();
  expect(await notes(page)).toEqual([`2026-01-01=${NOTE}`]);
  await page.close();
  expect(await notes(await ouvrir())).toEqual([`2026-01-01=${NOTE}`]);
});

test('persiste après la fermeture complète du navigateur, avec et sans verrou', async ({ playwright, browserName, baseURL }) => {
  const profile = await mkdtemp(join(tmpdir(), 'lunea-profil-'));
  const start = async () => {
    const context = await playwright[browserName].launchPersistentContext(profile);
    await prepare(context);
    return { context, page: await visit(context, baseURL!) };
  };
  try {
    let { context, page } = await start();
    await save(page, '2026-01-01', NOTE);
    await context.close();
    ({ context, page } = await start());
    expect(await notes(page)).toEqual([`2026-01-01=${NOTE}`]);
    expect(await enable(page)).toBe('ok');
    await context.close();
    ({ context, page } = await start());
    expect(await state(page)).toBe('locked');
    expect(await unlock(page)).toBe('ok');
    expect(await notes(page)).toEqual([`2026-01-01=${NOTE}`]);
    await context.close();
    // The note never reached the disk in clear, whatever file the engine used.
    const files = await readdir(profile, { recursive: true, withFileTypes: true });
    let read = 0;
    for (const file of files.filter(item => item.isFile())) {
      const content = await readFile(join(file.parentPath, file.name));
      read += 1;
      for (const encoding of ['utf8', 'utf16le'] as const) {
        expect(content.includes(Buffer.from(NOTE, encoding)), file.name).toBe(false);
        expect(content.includes(Buffer.from(PHRASE, encoding)), file.name).toBe(false);
      }
    }
    expect(read).toBeGreaterThan(0);
  } finally { await rm(profile, { recursive: true, force: true }); }
});

for (const locks of [true, false]) {
  test(`deux onglets écrivent en même temps ${locks ? 'sans perte' : 'sans perte silencieuse, même sans Web Locks'}`, async ({ ouvrir }) => {
    const pages = [await ouvrir(), await ouvrir()];
    const results = (await Promise.all(pages.map((page, tab) => page.evaluate(async ([month, web]) => {
      if (!web) Object.defineProperty(navigator, 'locks', { value: undefined });
      const depot = await coffre.vault.open(), done: string[] = [];
      for (let day = 10; day < 25; day++) {
        const date = `2026-0${month}-${day}`;
        done.push(`${await coffre.outcome(depot.saveEntry(coffre.entry(date)))}|${date}=`);
      }
      return done;
    }, [tab + 1, locks] as const)))).flat();
    const written = results.filter(item => item.startsWith('ok|')).map(item => item.slice(3)).sort();
    if (locks) expect(written).toHaveLength(30);
    test.info().annotations.push({ type: 'écritures', description: `${written.length} confirmées, ${30 - written.length} refusées` });
    // Every other write was refused out loud: what was confirmed is exactly what is stored.
    expect(results.filter(item => !/^(ok|conflict : .*)\|/.test(item))).toEqual([]);
    for (const page of pages) expect(await notes(page)).toEqual(written);
    const revision = await pages[0].evaluate(async () => (await (await coffre.vault.open()).snapshot()).revision);
    expect(revision).toBe(written.length);
  });
}

test('avertit les autres onglets, puis plus après désabonnement', async ({ ouvrir }) => {
  const [one, two] = [await ouvrir(), await ouvrir()];
  await two.evaluate(() => {
    window.signal = 0;
    const stop = coffre.vault.onExternalChange(() => { window.signal += 1; if (window.signal === 2) stop(); });
  });
  await save(one, '2026-01-01');
  await expect.poll(() => two.evaluate(() => window.signal)).toBe(1);
  expect(await notes(two)).toEqual(['2026-01-01=']);
  expect(await enable(one)).toBe('ok');
  await expect.poll(() => two.evaluate(() => window.signal)).toBe(2);
  expect(await state(two)).toBe('locked');
  await save(one, '2026-01-02');
  await two.waitForTimeout(300);
  expect(await two.evaluate(() => window.signal)).toBe(2);
});

test('refuse et conserve un contenu altéré ou incomplet, jusqu’à l’effacement confirmé', async ({ ouvrir }) => {
  const page = await ouvrir();
  const damages = ['cipher', 'iv', 'revision', 'courant', 'trousseau', 'valeur'] as const;
  for (const damage of damages) {
    await save(page, '2026-01-01', 'a');
    await save(page, '2026-01-02', 'b');
    await page.evaluate(async kind => {
      window.depot = await coffre.vault.open();
      const current = await coffre.raw('readonly', store => store.get('courant'));
      if (kind === 'cipher' || kind === 'iv') current[kind][3] ^= 1;
      if (kind === 'revision') current.revision += 1;
      if (kind === 'courant' || kind === 'trousseau') await coffre.raw('readwrite', store => store.delete(kind));
      else await coffre.raw('readwrite', store => store.put(kind === 'valeur' ? 'abîmé' : current, 'courant'));
    }, damage);
    const before = await dump(page);
    expect(await state(page), damage).toBe('unreadable');
    const attempts = await page.evaluate(async () => [
      await coffre.outcome(coffre.vault.open()),
      await coffre.outcome(window.depot.snapshot()),
      await coffre.outcome(window.depot.saveEntry(coffre.entry('2026-02-01'))),
      await coffre.outcome(coffre.vault.enableLock('phrase fictive')),
    ]);
    for (const attempt of attempts) expect(attempt, damage).toMatch(/^unreadable : Journal illisible/);
    expect(await dump(page), damage).toBe(before);
    await page.evaluate(() => coffre.vault.eraseForgotten());
    expect(await notes(page)).toEqual([]);
  }
});

test('conserve la génération précédente', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01');
  const first = await page.evaluate(async () => coffre.hex((await coffre.raw('readonly', store => store.get('courant'))).cipher));
  await save(page, '2026-01-02');
  expect(await page.evaluate(async () => coffre.hex((await coffre.raw('readonly', store => store.get('precedent'))).cipher))).toBe(first);
});

test('verrouille : rien en clair, aucune clé exploitable, mauvaise phrase refusée', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01', NOTE);
  await save(page, '2026-01-02', NOTE);
  const before = JSON.parse(await dump(page));
  expect(JSON.stringify(before)).toContain('CryptoKey extractable=false');
  expect(await enable(page, 'court')).toMatch(/^phrase : .*au moins 8 caractères/);
  expect(JSON.parse(await dump(page))).toEqual(before);

  // Records the raw keys handled in memory, to look for them in the store afterwards.
  const secrets = await page.evaluate(async phrase => {
    const seen: string[] = [], importKey = crypto.subtle.importKey;
    crypto.subtle.importKey = function (this: SubtleCrypto, ...args: any[]) {
      seen.push(coffre.hex(new Uint8Array(args[1])));
      return (importKey as any).apply(this, args);
    } as typeof importKey;
    window.depot = await coffre.vault.open();
    await coffre.vault.enableLock(phrase);
    crypto.subtle.importKey = importKey;
    return seen;
  }, PHRASE);
  expect(secrets).toHaveLength(2);
  const text = await dump(page), after = JSON.parse(text);
  const hex = (value: string) => Buffer.from(value, 'utf8').toString('hex');
  for (const secret of [...secrets, NOTE, hex(NOTE), PHRASE, hex(PHRASE), 'CryptoKey', '2026-01-0', hex('2026-01-0')]) expect(text).not.toContain(secret);
  expect(after.map(([key]: [string]) => key).sort()).toEqual(['courant', 'precedent', 'trousseau']);
  for (const [key, value] of before) if (key !== 'trousseau') expect(text).not.toContain(value.cipher);

  // The tab that activated the lock goes on; a second activation is refused.
  expect(await page.evaluate(async () => (await window.depot.snapshot()).entries.length)).toBe(2);
  expect(await enable(page, OTHER)).toContain('déjà activé');

  await page.evaluate(() => coffre.vault.lock());
  expect(await state(page)).toBe('locked');
  for (const attempt of await page.evaluate(async () => [
    await coffre.outcome(coffre.vault.open()), await coffre.outcome(window.depot.snapshot()),
    await coffre.outcome(window.depot.saveEntry(coffre.entry('2026-03-01'))), await coffre.outcome(window.depot.erase()),
  ])) expect(attempt).toMatch(/^locked : /);
  expect(await unlock(page, OTHER)).toMatch(/^phrase : Phrase de verrouillage incorrecte/);
  expect(await page.evaluate(p => coffre.outcome(coffre.vault.disableLock(p)), OTHER)).toMatch(/^phrase : /);
  expect(await state(page)).toBe('locked');
  expect(await dump(page)).toBe(text);

  // Same phrase, other Unicode form. The former repository stays refused.
  expect(await unlock(page, PHRASE.normalize('NFD'))).toBe('ok');
  expect(await notes(page)).toEqual([`2026-01-01=${NOTE}`, `2026-01-02=${NOTE}`]);
  expect(await page.evaluate(() => coffre.outcome(window.depot.snapshot()))).toMatch(/^locked : /);
  await save(page, '2026-01-03', NOTE);
  expect(await dump(page)).not.toContain('CryptoKey');

  expect(await page.evaluate(p => coffre.outcome(coffre.vault.disableLock(p)), PHRASE)).toBe('ok');
  await page.reload();
  expect(await notes(page)).toHaveLength(3);
});

test('signale un journal altéré après la bonne phrase', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01');
  await enable(page);
  await page.evaluate(async () => {
    coffre.vault.lock();
    const current = await coffre.raw('readonly', store => store.get('courant'));
    current.cipher[0] ^= 1;
    await coffre.raw('readwrite', store => store.put(current, 'courant'));
  });
  expect(await state(page)).toBe('locked');
  expect(await unlock(page)).toMatch(/^unreadable : /);
  expect(await state(page)).toBe('unreadable');
});

test('lock() pendant une opération ne laisse ni clé ni dépôt utilisable', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01');
  // An unprotected journal can be opened again, but the former repository is dead.
  expect(await page.evaluate(async () => {
    const depot = await coffre.vault.open(), late = depot.snapshot();
    coffre.vault.lock();
    return [await coffre.outcome(late), await coffre.outcome(depot.snapshot()), await coffre.outcome(coffre.vault.open())].map(item => item.split(' ')[0]);
  })).toEqual(['locked', 'locked', 'ok']);
  await enable(page);
  expect(await page.evaluate(async phrase => {
    coffre.vault.lock();
    const late = coffre.vault.unlock(phrase);
    setTimeout(() => coffre.vault.lock(), 0);
    return [(await coffre.outcome(late)).split(' ')[0], await coffre.vault.state()];
  }, PHRASE)).toEqual(['locked', 'locked']);
});

/** Calls in the page the operation under test; `next` only serves to change the phrase. */
const run = (page: Page, action: 'enableLock' | 'disableLock' | 'changePhrase', phrase: string, next = '') =>
  page.evaluate(([name, first, second]) => coffre.outcome(name === 'changePhrase' ? coffre.vault.changePhrase(first, second) : coffre.vault[name](first)), [action, phrase, next] as const);

for (const action of ['enableLock', 'disableLock', 'changePhrase'] as const) {
  test(`${action} annulé à chaque étape de la transaction laisse l’ancien état intact`, async ({ ouvrir }) => {
    const page = await ouvrir();
    await save(page, '2026-01-01', 'a');
    await save(page, '2026-01-02', 'b');
    if (action !== 'enableLock') await enable(page);
    const before = await dump(page);
    for (const step of [1, 2, 3]) {
      const result = await page.evaluate(async ([name, phrase, next, at]) => {
        const put = IDBObjectStore.prototype.put;
        let count = 0;
        IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
          const request = (put as any).apply(this, args);
          if (++count === at) this.transaction.abort();
          return request;
        } as typeof put;
        const outcome = await coffre.outcome(coffre.vault[name](phrase, next));
        IDBObjectStore.prototype.put = put;
        return outcome;
      }, [action, PHRASE, OTHER, step] as const);
      expect(result).toMatch(/^failed : /);
      expect(await dump(page)).toBe(before);
      expect(await notes(page)).toEqual(['2026-01-01=a', '2026-01-02=b']);
    }
  });

  test(`${action} interrompu par la fermeture brutale de la page`, async ({ ouvrir, browserName }) => {
    test.setTimeout(120_000);
    let page = await ouvrir();
    await save(page, '2026-01-01', 'a');
    await save(page, '2026-01-02', 'b');
    if (action !== 'enableLock') await enable(page);
    const seen = new Set<string>();
    let phrase = PHRASE;
    // -1: frozen inside the transaction, after the second write. Others: closed after that many milliseconds.
    for (const delay of [-1, 0, 20, 60, 100, 140, 180, 220, 260, 320, 400, 600]) {
      if (delay < 0 && frozenPageSurvives(browserName)) continue;
      // Back to the state the operation starts from.
      if (action === 'enableLock') {
        const locked = await page.evaluate(async () => (await coffre.raw('readonly', store => store.get('trousseau'))).kind === 'phrase');
        if (locked) expect(await run(page, 'disableLock', PHRASE)).toBe('ok');
      } else if (await page.evaluate(async () => (await coffre.raw('readonly', store => store.get('trousseau'))).kind === 'free')) {
        expect(await enable(page)).toBe('ok');
      }
      const next = phrase === PHRASE ? OTHER : PHRASE;
      const before = await dump(page);
      const reached = page.waitForEvent('console', { predicate: message => message.text() === 'écriture', timeout: 5_000 }).catch(() => null);
      void page.evaluate(([name, first, second, freeze]) => {
        if (freeze) {
          const put = IDBObjectStore.prototype.put;
          let count = 0;
          IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
            const request = (put as any).apply(this, args);
            if (++count === 2) { console.log('écriture'); for (;;); }
            return request;
          } as typeof put;
        }
        return coffre.outcome(coffre.vault[name](first, second));
      }, [action, phrase, next, delay < 0] as const).catch(() => undefined);
      if (delay < 0) expect(await reached, 'la transaction n’a pas été atteinte').not.toBeNull();
      else await page.waitForTimeout(delay);
      await page.close();
      page = await ouvrir();
      const now = await state(page), after = await dump(page);
      seen.add(after === before ? 'ancien' : 'nouveau');
      if (delay < 0) expect(after).toBe(before);
      // Untouched, or entirely new: no former record beside a new key.
      if (after !== before) {
        const former = JSON.parse(before), next = JSON.parse(after);
        for (const [key, value] of next) expect(value.keyId, key).not.toBe(former[0][1].keyId);
      }
      expect(['open', 'locked']).toContain(now);
      if (action === 'changePhrase') {
        // Exactly one of the two phrases opens the journal.
        expect(now).toBe('locked');
        const [valid, refused] = after === before ? [phrase, next] : [next, phrase];
        expect(await unlock(page, refused)).toMatch(/^phrase : /);
        phrase = valid;
      }
      if (now === 'locked') expect(await unlock(page, phrase)).toBe('ok');
      expect(await notes(page)).toEqual(['2026-01-01=a', '2026-01-02=b']);
    }
    test.info().annotations.push({ type: 'états observés', description: [...seen].join(', ') });
  });
}

test('refuse un aperçu d’import périmé, y compris après un effacement', async ({ ouvrir }) => {
  const [one, two] = [await ouvrir(), await ouvrir()];
  const preview = () => one.evaluate(async () => {
    window.depot = await coffre.vault.open();
    const { revision, ...data } = await window.depot.snapshot();
    window.apercu = await window.depot.previewImport({ ...data, entries: [coffre.entry('2026-05-01', 'import')] });
  });
  const apply = () => one.evaluate(() => coffre.outcome(window.depot.applyImport(window.apercu as any)));
  await preview();
  await save(two, '2026-01-01');
  expect(await apply()).toContain('Le journal a changé');
  await two.evaluate(async () => (await coffre.vault.open()).erase());
  expect(await apply()).toContain('Le journal a changé');
  expect(await notes(two)).toEqual([]);
  await preview();
  expect(await apply()).toBe('ok');
  expect(await notes(two)).toEqual(['2026-05-01=import']);
});

test('efface toutes les générations et renouvelle la clé', async ({ ouvrir }) => {
  const page = await ouvrir();
  const ring = () => page.evaluate(async () => (await coffre.raw('readonly', store => store.get('trousseau'))).keyId);
  await save(page, '2026-01-01', 'a');
  await save(page, '2026-01-02', 'b');
  const former = JSON.parse(await dump(page)), key = await ring();
  await page.evaluate(async () => (await coffre.vault.open()).erase());
  const text = await dump(page);
  expect(await ring()).not.toBe(key);
  for (const [name, value] of former) if (name !== 'trousseau') expect(text).not.toContain(value.cipher);
  expect(text).not.toContain('precedent');
  expect(await notes(page)).toEqual([]);

  // Forgotten phrase: refused while the journal can be read, possible once locked.
  await save(page, '2026-01-03', 'c');
  expect(await page.evaluate(() => coffre.outcome(coffre.vault.eraseForgotten()))).toContain('Le journal est accessible');
  await enable(page);
  await page.evaluate(() => { coffre.vault.lock(); return coffre.vault.eraseForgotten(); });
  expect(await state(page)).toBe('open');
  expect(await notes(page)).toEqual([]);
});

test('quota dépassé : message clair et ancien journal intact', async ({ ouvrir, browserName, context, baseURL }) => {
  const page = await ouvrir();
  // Before the first write: Chromium remembers the remaining space for a while.
  const limit = async (quotaSize: number) => {
    if (browserName === 'chromium') await (await context.newCDPSession(page)).send('Storage.overrideQuotaForOrigin', { origin: baseURL!, quotaSize });
  };
  await limit(1_000_000);
  await save(page, '2026-01-01', 'a');
  const before = await dump(page);
  // Simulated in both engines, then provoked for real where the engine allows it.
  const simulated = await page.evaluate(async () => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('plein', 'QuotaExceededError'); };
    const outcome = await coffre.outcome(coffre.save('2026-01-02'));
    IDBObjectStore.prototype.put = put;
    return outcome;
  });
  expect(simulated).toMatch(/^quota : L’espace de stockage est insuffisant/);
  if (browserName === 'chromium') {
    expect(await page.evaluate(() => coffre.outcome(coffre.save('2026-01-02', 'x'.repeat(3_000_000))))).toMatch(/^quota : /);
  }
  expect(await dump(page)).toBe(before);
  // Space is freed, as the message asks. Chromium may still count the refused write for a moment.
  await limit(100_000_000);
  await expect(() => save(page, '2026-01-02', 'b')).toPass({ timeout: 20_000 });
  expect(await notes(page)).toEqual(['2026-01-01=a', '2026-01-02=b']);
});

test('base ou format plus récents : aucune écriture, aucun effacement possible', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01', 'a');
  const attempts = () => page.evaluate(async () => [
    await coffre.outcome(coffre.vault.state()), await coffre.outcome(coffre.vault.open()),
    await coffre.outcome(coffre.vault.enableLock('phrase fictive')), await coffre.outcome(coffre.vault.eraseForgotten()),
  ]);
  await page.evaluate(async () => {
    const current = await coffre.raw('readonly', store => store.get('courant'));
    await coffre.raw('readwrite', store => store.put({ ...current, format: 2 }, 'courant'));
  });
  let before = await dump(page);
  for (const attempt of await attempts()) expect(attempt).toMatch(/^newer : .*plus récente/);
  expect(await dump(page)).toBe(before);

  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('lunea', 2);
    open.onsuccess = () => { open.result.close(); resolve(); };
    open.onerror = () => reject(open.error);
  }));
  before = await dump(page);
  for (const attempt of await attempts()) expect(attempt).toMatch(/^newer : .*plus récente/);
  expect(await dump(page)).toBe(before);
});

test('base bloquée ou verrou retenu par une autre fenêtre : erreur après attente, sans écriture', async ({ ouvrir }) => {
  const [one, two] = [await ouvrir(), await ouvrir()];
  await save(one, '2026-01-01', 'a');
  const quick = (page: Page) => page.evaluate(async () => {
    const other = coffre.createVault({ derive: coffre.derivePhraseKey, wait: 500 });
    return coffre.outcome(other.open().then(depot => depot.saveEntry(coffre.entry('2026-01-02'))));
  });
  await two.evaluate(() => new Promise<void>(resolve => { void navigator.locks.request('lunea', () => { resolve(); return new Promise(() => {}); }); }));
  expect(await quick(one)).toMatch(/^blocked : Une autre fenêtre/);
  await two.reload();
  expect(await notes(one)).toEqual(['2026-01-01=a']);

  // A connection that ignores versionchange, plus a pending upgrade, holds every later opening.
  await two.evaluate(() => new Promise<void>(resolve => {
    const open = indexedDB.open('lunea');
    open.onsuccess = () => {
      window.bloque = open.result;
      const upgrade = indexedDB.open('lunea', 2);
      upgrade.onblocked = () => resolve();
      upgrade.onupgradeneeded = () => upgrade.transaction!.abort();
      upgrade.onerror = event => event.preventDefault();
    };
  }));
  expect(await quick(one)).toMatch(/^blocked : Une autre fenêtre/);
  await two.evaluate(() => window.bloque.close());
  await expect.poll(() => notes(one)).toEqual(['2026-01-01=a']);
});

test('sans IndexedDB ni WebCrypto : message clair', async ({ ouvrir }) => {
  const page = await ouvrir();
  expect(await page.evaluate(async () => {
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
    return [await coffre.outcome(coffre.vault.state()), await coffre.outcome(coffre.vault.open())];
  })).toEqual(Array(2).fill(expect.stringMatching(/^unavailable : Ce navigateur ne permet pas/)));
  await page.reload();
  expect(await page.evaluate(() => {
    Object.defineProperty(crypto, 'subtle', { value: undefined });
    return coffre.outcome(coffre.vault.open());
  })).toMatch(/^unavailable : /);
  await page.reload();
  expect(await state(page)).toBe('empty');
});

test('l’application exportée retrouve la journée enregistrée après rechargement', async ({ page, ouvrir }) => {
  await simulateStandalone(page);
  await page.goto('/app/');
  await page.getByRole('button', { name: /^Enregistrer/ }).first().click();
  await expect(page.getByRole('alertdialog')).toContainText('Journal enregistré');
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Journal' })).toBeVisible();
  // The test page reads, through its own copy of the vault, what the application stored.
  expect(await notes(await ouvrir())).toHaveLength(1);
});

test('change la phrase sans jamais enregistrer de journal non protégé', async ({ ouvrir }) => {
  const [page, other, closed] = [await ouvrir(), await ouvrir(), await ouvrir()];
  const change = (target: Page, current: string, next: string) => run(target, 'changePhrase', current, next);
  await save(page, '2026-01-01', NOTE);
  expect(await change(page, PHRASE, OTHER)).toContain('n’est pas activé');
  await enable(page);
  await save(page, '2026-01-02', NOTE);
  const before = await dump(page);
  expect(await change(page, OTHER, 'troisième phrase')).toMatch(/^phrase : Phrase de verrouillage incorrecte/);
  expect(await change(page, PHRASE, 'court')).toMatch(/^phrase : .*au moins 8 caractères/);
  expect(await dump(page)).toBe(before);

  expect(await unlock(other)).toBe('ok');
  for (const target of [page, other]) await target.evaluate(async () => { window.depot = await coffre.vault.open(); });
  await other.evaluate(() => { window.signal = 0; coffre.vault.onExternalChange(() => { window.signal += 1; }); });
  // Every key written during the change is a wrapped one.
  const kinds = await page.evaluate(async ([current, next]) => {
    const put = IDBObjectStore.prototype.put, seen: string[] = [];
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
      if (args[1] === 'trousseau') seen.push(args[0].kind);
      return (put as any).apply(this, args);
    } as typeof put;
    await coffre.vault.changePhrase(current, next);
    IDBObjectStore.prototype.put = put;
    return seen;
  }, [PHRASE, OTHER]);
  expect(kinds).toEqual(['phrase']);
  const text = await dump(page);
  for (const [key, value] of JSON.parse(before)) expect(text, key).not.toContain(value.cipher ?? value.wrapped);
  for (const [, value] of JSON.parse(before)) expect(text).not.toContain(value.keyId);

  // This tab goes on, its open repository included; the other one must ask for the new phrase.
  expect(await page.evaluate(() => coffre.outcome(window.depot.saveEntry(coffre.entry('2026-01-03'))))).toBe('ok');
  await expect.poll(() => other.evaluate(() => window.signal)).toBeGreaterThan(0);
  expect(await state(other)).toBe('locked');
  expect(await other.evaluate(() => coffre.outcome(window.depot.snapshot()))).toMatch(/^locked : /);
  expect(await other.evaluate(() => coffre.outcome(window.depot.saveEntry(coffre.entry('2026-01-04'))))).toMatch(/^locked : /);
  expect(await unlock(other, PHRASE)).toMatch(/^phrase : /);
  expect(await unlock(other, OTHER)).toBe('ok');
  expect(await notes(other)).toHaveLength(3);

  // From a locked tab, the change succeeds without opening the journal there.
  expect(await change(closed, OTHER, PHRASE)).toBe('ok');
  expect(await state(closed)).toBe('locked');
  expect(await unlock(closed)).toBe('ok');
});

/** Damages the current state from outside the vault, as a storage failure would. */
const damage = (page: Page, kind: 'altéré' | 'absent' | 'révision' = 'altéré', key = 'courant') => page.evaluate(async ([how, name]) => {
  const value = await coffre.raw('readonly', store => store.get(name));
  if (how === 'altéré') value.cipher[0] ^= 1;
  if (how === 'révision') value.revision = Number.MAX_SAFE_INTEGER - 1;
  if (how === 'absent') await coffre.raw('readwrite', store => store.delete(name));
  else await coffre.raw('readwrite', store => store.put(value, name));
}, [kind, key] as const);
const canRecover = (page: Page) => page.evaluate(() => coffre.vault.canRecover());
const recover = (page: Page) => page.evaluate(() => coffre.outcome(coffre.vault.recoverPrevious()));
const revision = (page: Page) => page.evaluate(async () => (await (await coffre.vault.open()).snapshot()).revision);

for (const kind of ['altéré', 'absent', 'révision'] as const) {
  test(`récupère la génération précédente quand l’état courant est ${kind === 'révision' ? 'de révision altérée' : kind}`, async ({ ouvrir }) => {
    const page = await ouvrir();
    await save(page, '2026-01-01', 'a');
    await save(page, '2026-01-02', 'b');
    const last = await revision(page);
    await damage(page, kind);
    expect(await canRecover(page)).toBe(true);
    expect(await recover(page)).toBe('ok');
    expect(await revision(page)).toBeGreaterThan(last);
    expect(await notes(page)).toEqual(['2026-01-01=a']);
    // A good generation remains, and the journal can be used again after a reload.
    await page.reload();
    await damage(page);
    expect(await recover(page)).toBe('ok');
    await save(page, '2026-01-03', 'c');
    expect(await notes(page)).toEqual(['2026-01-01=a', '2026-01-03=c']);
  });
}

test('refuse de récupérer, sans écrire, quand ce n’est pas possible', async ({ ouvrir }) => {
  const page = await ouvrir();
  const refused = async (pattern: RegExp) => {
    const before = await dump(page);
    expect(await canRecover(page)).toBe(false);
    expect(await recover(page)).toMatch(pattern);
    expect(await dump(page)).toBe(before);
  };
  await page.evaluate(() => coffre.vault.state());
  await refused(/^conflict : .*lisible/);
  await save(page, '2026-01-01', 'a');
  await refused(/^conflict : .*lisible/);
  await damage(page);
  await refused(/^unreadable : Aucune version précédente/);
  await page.evaluate(() => coffre.vault.eraseForgotten());
  await save(page, '2026-01-01', 'a');
  await save(page, '2026-01-02', 'b');
  await damage(page, 'altéré', 'precedent');
  await refused(/^conflict : .*lisible/);
  await damage(page);
  await refused(/^unreadable : Aucune version précédente/);
  await damage(page, 'absent', 'trousseau');
  await refused(/^unreadable : /);
});

test('récupère un journal verrouillé après la phrase, jamais avant', async ({ ouvrir }) => {
  const page = await ouvrir();
  await save(page, '2026-01-01', NOTE);
  await save(page, '2026-01-02', 'b');
  await enable(page);
  await damage(page);
  await page.reload();
  const before = await dump(page);
  expect(await state(page)).toBe('locked');
  expect(await canRecover(page)).toBe(false);
  expect(await recover(page)).toMatch(/^locked : /);
  expect(await unlock(page, OTHER)).toMatch(/^phrase : /);
  expect(await recover(page)).toMatch(/^locked : /);
  expect(await unlock(page)).toMatch(/^unreadable : /);
  expect(await state(page)).toBe('unreadable');
  expect(await dump(page)).toBe(before);
  expect(await canRecover(page)).toBe(true);
  expect(await recover(page)).toBe('ok');
  expect(await notes(page)).toEqual([`2026-01-01=${NOTE}`]);
  expect(await dump(page)).not.toContain('CryptoKey');
  await page.reload();
  expect(await state(page)).toBe('locked');
  expect(await unlock(page)).toBe('ok');
});

test('récupération interrompue à chaque écriture : rien ne change et elle reste possible', async ({ ouvrir, browserName }) => {
  let page = await ouvrir();
  await save(page, '2026-01-01', 'a');
  await save(page, '2026-01-02', 'b');
  await damage(page);
  const before = await dump(page);
  for (const at of [1, 2]) {
    expect(await page.evaluate(async step => {
      const put = IDBObjectStore.prototype.put;
      let count = 0;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
        const request = (put as any).apply(this, args);
        if (++count === step) this.transaction.abort();
        return request;
      } as typeof put;
      const outcome = await coffre.outcome(coffre.vault.recoverPrevious());
      IDBObjectStore.prototype.put = put;
      return outcome;
    }, at)).toMatch(/^failed : /);
    expect(await dump(page)).toBe(before);
    if (frozenPageSurvives(browserName)) continue;
    // Then the page itself disappears, frozen just after that write.
    const reached = page.waitForEvent('console', { predicate: message => message.text() === 'écriture', timeout: 5_000 });
    void page.evaluate(step => {
      const put = IDBObjectStore.prototype.put;
      let count = 0;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: any[]) {
        const request = (put as any).apply(this, args);
        if (++count === step) { console.log('écriture'); for (;;); }
        return request;
      } as typeof put;
      return coffre.outcome(coffre.vault.recoverPrevious());
    }, at).catch(() => undefined);
    await reached;
    await page.close();
    page = await ouvrir();
    expect(await dump(page)).toBe(before);
    expect(await canRecover(page)).toBe(true);
  }
  expect(await recover(page)).toBe('ok');
  expect(await notes(page)).toEqual(['2026-01-01=a']);
});
