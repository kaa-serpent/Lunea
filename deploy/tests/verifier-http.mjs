// Contrôle le contrat HTTP de l'image.
//   node verifier-http.mjs <url> <sha> <url de contrôle du faux ANSM> [court]
// « court » : le serveur testé garde les flux 1 s au lieu d'1 h, pour éprouver la réponse périmée.
import assert from 'node:assert/strict';
import { request } from 'node:http';

const [base, sha, controle, phase] = process.argv.slice(2);
const appel = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const requete = request(new URL(base), { method, path, headers }, response => {
    const morceaux = [];
    response.on('data', m => morceaux.push(m));
    response.on('error', () => resolve({ coupee: true, taille: Buffer.concat(morceaux).length }));
    response.on('end', () => { const octets = Buffer.concat(morceaux); resolve({ status: response.statusCode, headers: response.headers, raw: response.rawHeaders, texte: octets.toString(), taille: octets.length }); });
  });
  requete.on('error', reject);
  requete.end(body);
});
const ansm = async chemin => (await fetch(controle + chemin)).json();
const pause = ms => new Promise(r => setTimeout(r, ms));
let total = 0;
const verifier = async (nom, fn) => { await fn(); total++; console.log('OK  ' + nom); };

const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const securite = ({ headers, raw }, ou) => {
  assert.equal(headers['content-security-policy'], csp, ou);
  assert.equal(headers['x-content-type-options'], 'nosniff', ou);
  assert.equal(headers['referrer-policy'], 'no-referrer', ou);
  assert.match(headers['permissions-policy'], /camera=\(\)/, ou);
  assert.equal(headers['strict-transport-security'], 'max-age=31536000', ou);
  const noms = raw.filter((_, i) => i % 2 === 0).map(n => n.toLowerCase());
  for (const nom of ['content-security-policy', 'cache-control', 'content-type', 'strict-transport-security'])
    assert.ok(noms.filter(n => n === nom).length <= 1, `${ou} : ${nom} en double`);
};
const flux = ['actualites', 'informations_securite', 'disponibilite_produits_sante'].map(nom => '/api/ansm/' + nom), relais = flux[0];

if (phase === 'court') {
  await ansm('/mode?m=normal');
  for (const chemin of flux) assert.equal((await appel(chemin)).status, 200);
  for (const mode of ['panne', 'enorme']) await verifier(`Réponse périmée servie, ANSM en mode ${mode}`, async () => {
    await ansm('/mode?m=' + mode);
    await pause(2100);
    for (const chemin of [...flux, ...flux]) {
      const r = await appel(chemin);
      assert.equal(r.status, 200); assert.ok(r.texte?.includes('Fictif'), 'contenu inattendu : ' + r.taille + ' octets'); securite(r, chemin);
      await pause(400);
    }
    assert.equal(new Set((await ansm('/')).map(d => d.url)).size, 3, "l'amont n'a pas été réessayé pour chaque flux");
  });
  await verifier('Le serveur reste sain ensuite', async () => {
    assert.equal((await appel('/api/health')).status, 200);
    await ansm('/mode?m=normal'); await pause(2100); await appel(relais); await pause(500);
    assert.equal((await appel(relais)).status, 200);
  });
} else {
  await verifier('Santé avec SHA', async () => {
    const r = await appel('/api/health');
    assert.equal(r.status, 200);
    assert.match(r.headers['content-type'], /^application\/json/);
    assert.deepEqual(JSON.parse(r.texte), { status: 'ok', sha });
    assert.equal(r.headers['cache-control'], 'no-store'); securite(r, 'santé');
  });
  const types = { '/': /^text\/html/, '/app/': /^text\/html/, '/app/index.html': /^text\/html/, '/manifest.webmanifest': /^application\/manifest\+json/, '/sw.js': /javascript/, '/sw-reminders.js': /javascript/ };
  for (const [chemin, type] of Object.entries(types)) await verifier(`${chemin} revalidé à chaque fois`, async () => {
    const r = await appel(chemin);
    assert.equal(r.status, 200); assert.match(r.headers['content-type'], type);
    assert.equal(r.headers['cache-control'], 'no-cache, no-transform'); assert.equal(r.headers['cdn-cache-control'], 'no-store');
    securite(r, chemin);
    const inchange = await appel(chemin, { headers: { 'If-None-Match': r.headers.etag } });
    assert.equal(inchange.status, 304); assert.equal(inchange.headers['cache-control'], 'no-cache, no-transform');
  });
  await verifier('/app redirigé vers /app/ sans hôte ni port interne', async () => {
    const r = await appel('/app'); assert.equal(r.status, 301); assert.equal(r.headers.location, '/app/'); securite(r, '/app');
  });
  await verifier('Fichiers hachés immuables et compressés', async () => {
    // Avec le vrai dist, le script est celui que charge l'application ; sinon, celui du faux dist.
    const script = (await appel('/app/')).texte.match(/\/_expo\/static\/[^"']+\.js/)?.[0] ?? '/_expo/static/js/web/index-0123456789abcdef.js';
    const r = await appel(script, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(r.status, 200); assert.match(r.headers['content-type'], /javascript/);
    assert.equal(r.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(r.headers['cdn-cache-control'], undefined);
    assert.equal(r.headers['content-encoding'], 'gzip'); assert.ok(r.taille < (await appel(script)).taille); securite(r, script);
  });
  for (const chemin of ['/_expo/static/js/absent.js', '/assets/absent.ttf', '/assets/', '/absent.js', '/app/absent', '/.env', '/api/', '/api/ansm/', '/api/ansm/disponibilite', '/api/ansm/actualites/', '/api/ansm/actualites/x', '/api/ansm/..%2f..%2frss'])
    await verifier(`404 réelle : ${chemin}`, async () => {
      const r = await appel(chemin);
      assert.equal(r.status, 404); assert.match(r.headers['content-type'], /^text\/plain/); assert.doesNotMatch(r.texte, /</);
      assert.doesNotMatch(r.headers['cache-control'], /immutable/); securite(r, chemin);
    });
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) await verifier(`${method} refusé`, async () => {
    for (const chemin of ['/', ...flux]) { const r = await appel(chemin, { method }); assert.equal(r.status, 405); assert.equal(r.headers.allow, 'GET, HEAD'); securite(r, chemin); }
  });
  for (const mode of ['panne', 'redirection']) await verifier(`ANSM en mode ${mode} sans cache : 503 en texte`, async () => {
    await ansm('/mode?m=' + mode);
    for (const chemin of flux) {
      const r = await appel(chemin);
      assert.equal(r.status, 503); assert.match(r.headers['content-type'], /^text\/plain/); assert.equal(r.headers.location, undefined); securite(r, chemin);
    }
  });
  await verifier("Relais : rien de la personne ne part vers l'ANSM, HEAD compris", async () => {
    await ansm('/mode?m=normal');
    const headers = { Cookie: 'secret=1', Authorization: 'Bearer secret', 'User-Agent': 'secret', Referer: 'https://secret.invalid/', 'X-Forwarded-For': '192.0.2.1', 'CF-Connecting-IP': '192.0.2.1', 'Accept-Language': 'secret' };
    assert.equal((await appel(relais + '?secret=1', { method: 'HEAD', headers })).status, 200);
    for (const chemin of flux.slice(1)) assert.equal((await appel(chemin + '?secret=1', { headers: { ...headers, 'Content-Length': '6' }, body: 'secret' })).status, 200);
    const recu = await ansm('/');
    assert.deepEqual(recu.map(d => [d.method, d.url]), flux.map(chemin => ['GET', chemin.replace('/api/ansm/', '/rss/') + '?domainesMedicaux=gynecologie']));
    assert.doesNotMatch(JSON.stringify(recu), /secret=|Bearer|"secret"|192\.0\.2\.1/);
    for (const d of recu) assert.deepEqual(Object.keys(d.headers).sort(), ['accept', 'host', 'user-agent']);
  });
  await verifier('Relais : cache, type imposé, en-têtes amont écartés', async () => {
    for (const chemin of flux) {
      const r = await appel(chemin + '?autre=2');
      assert.equal(r.status, 200); assert.match(r.texte, /Fictif/);
      assert.equal(r.headers['content-type'], 'application/xml; charset=utf-8'); assert.equal(r.headers['cache-control'], 'no-store');
      for (const nom of ['set-cookie', 'clear-site-data', 'access-control-allow-origin', 'x-varnish']) assert.equal(r.headers[nom], undefined, nom);
      securite(r, chemin);
    }
    assert.equal((await ansm('/')).length, 3, 'le cache aurait dû répondre');
  });
}
console.log(`${total} contrôles réussis.`);
