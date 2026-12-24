// Faux site de l'ANSM en HTTPS, piloté par un port HTTP de contrôle.
//   node faux-ansm.mjs <certificat> <clé> <port HTTPS> <port de contrôle>
import { createServer as https } from 'node:https';
import { createServer as http } from 'node:http';
import { readFileSync } from 'node:fs';

const [cert, key, port, controle] = process.argv.slice(2);
let mode = 'normal', demandes = [];
const flux = '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Fictif</title></channel></rss>';

https({ cert: readFileSync(cert), key: readFileSync(key) }, (request, response) => {
  demandes.push({ method: request.method, url: request.url, headers: request.headers });
  if (mode === 'panne') return void response.writeHead(500).end('panne');
  if (mode === 'redirection') return void response.writeHead(302, { Location: 'https://exemple.invalid/' }).end();
  if (mode === 'enorme') {
    // Sans Content-Length : 40 Mo, bien au-delà du tmpfs du relais.
    response.writeHead(200, { 'Content-Type': 'application/xml' });
    let reste = 640; const bloc = Buffer.alloc(65536, 'x');
    const suite = () => { while (reste-- > 0) if (!response.write(bloc)) return void response.once('drain', suite); response.end(); };
    response.on('error', () => {});
    return void suite();
  }
  response.writeHead(200, {
    'Content-Type': 'text/html', 'Set-Cookie': 'suivi=1', 'Clear-Site-Data': '"*"', 'Access-Control-Allow-Origin': '*',
    'Content-Security-Policy': 'default-src *', 'Cache-Control': 'private, max-age=0', 'X-Varnish': '1',
  }).end(flux);
}).listen(Number(port));

http((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/mode') { mode = url.searchParams.get('m'); demandes = []; }
  response.end(JSON.stringify(demandes));
}).listen(Number(controle));
