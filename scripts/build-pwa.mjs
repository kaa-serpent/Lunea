// Turns the Expo export into the published site. Usage:
//   node scripts/build-pwa.mjs [dist]        after `expo export`
//   node scripts/build-pwa.mjs --sw [dist]   rewrites only the service worker, for a dist already built
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2), onlyWorker = args[0] === '--sw';
const dist = resolve(args[onlyWorker ? 1 : 0] ?? join(project, 'dist'));
const at = (...path) => join(dist, ...path);
const sha256 = (content, encoding) => createHash('sha256').update(content).digest(encoding);
const list = async folder => (await readdir(at(folder), { recursive: true, withFileTypes: true }))
  .filter(item => item.isFile()).map(item => join(item.parentPath, item.name).slice(dist.length).replaceAll('\\', '/')).sort();

async function buildSite() {
  await mkdir(at('app'), { recursive: true });
  await rename(at('index.html'), at('app/index.html'));
  await rename(at('presentation/index.html'), at('index.html'));
  await rm(at('metadata.json'), { force: true });
  const environment = await readFile(join(project, 'src/pwa/environment.ts'), 'utf8');
  await writeFile(at('presentation/environment.js'), stripTypeScriptTypes(environment));

  // Everything but the entry points gets a hashed name under /assets/, which is served as immutable.
  const names = new Map();
  const rewrite = text => [...names].reduce((result, [from, to]) => result.replaceAll(from, to), text);
  const files = [...await list('icons'), ...await list('presentation')];
  // Pictures first, then the files that name others: a hash must cover the final content.
  const rank = file => ['.css', '.js'].indexOf(extname(file)) + (basename(file) === 'presentation.js' ? 1 : 0);
  await mkdir(at('assets/site'), { recursive: true });
  for (const file of files.sort((a, b) => rank(a) - rank(b))) {
    const text = ['.css', '.js'].includes(extname(file));
    const content = text ? rewrite(await readFile(at(file), 'utf8')) : await readFile(at(file));
    const name = `/assets/site/${basename(file, extname(file))}.${sha256(content, 'hex').slice(0, 16)}${extname(file)}`;
    await writeFile(at(name), content);
    names.set(file, name);
  }
  await rm(at('icons'), { recursive: true });
  await rm(at('presentation'), { recursive: true });
  for (const file of ['index.html', 'app/index.html', 'manifest.webmanifest']) {
    const content = rewrite(await readFile(at(file), 'utf8'));
    const missing = content.match(/["'(]\/(?:icons|presentation)\/[^"')]*/);
    if (missing) throw new Error(`${file} : fichier introuvable ${missing[0].slice(1)}`);
    await writeFile(at(file), content);
  }
  if (/<script(?![^>]*\bsrc=)|\son\w+=/i.test(await readFile(at('index.html'), 'utf8') + await readFile(at('app/index.html'), 'utf8')))
    throw new Error('Script en ligne interdit par la politique de sécurité.');
}

async function buildWorker() {
  const page = await readFile(at('app/index.html'), 'utf8');
  const files = [...await list('_expo'), ...await list('assets')]
    // The presentation page stays online only. The app page needs just its own icons.
    .filter(file => !file.endsWith('.map') && (!file.startsWith('/assets/site/') || page.includes(file)));
  if (!files.some(file => file.endsWith('.js'))) throw new Error('Export incomplet : aucun script d’application.');
  const entries = [];
  let size = 0;
  for (const [url, file] of [['/app/', 'app/index.html'], ['/manifest.webmanifest', 'manifest.webmanifest'], ...files.map(file => [encodeURI(file), file])]) {
    const content = await readFile(at(file));
    size += content.length;
    entries.push([url, 'sha256-' + sha256(content, 'base64')]);
  }
  const source = await readFile(join(project, 'public/sw.js'), 'utf8'), reminders = await readFile(at('sw-reminders.js'));
  // Installed apps replay the page with the headers it was stored with: new headers need a new version.
  const headers = await readFile(join(project, 'deploy/image/entetes.conf'), 'utf8');
  const reminderHash = sha256(reminders, 'hex').slice(0, 16);
  const version = sha256(source + reminderHash + headers + JSON.stringify(entries), 'hex').slice(0, 16);
  await writeFile(at('sw.js'), source.replace('__REMINDERS__', reminderHash).replace('__VERSION__', version)
    .replace('/* __FILES__ */', () => '\n' + entries.map(entry => '    ' + JSON.stringify(entry)).join(',\n') + '\n  '));
  console.log(`Service worker ${version} : ${entries.length} fichiers, ${(size / 1e6).toFixed(1)} Mo hors ligne.`);
}

if (!onlyWorker) await buildSite();
await buildWorker();
