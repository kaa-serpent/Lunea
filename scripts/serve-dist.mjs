// Serves the published site for the browser tests, with the security headers of the real hosting.
// Usage: node scripts/serve-dist.mjs [port] [folder]. Port 0 picks a free one, printed on the first line.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[2] ?? 4173), root = resolve(process.argv[3] ?? fileURLToPath(new URL('../dist/', import.meta.url)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8' };
const security = {
  // Same policy as deploy/image/entetes.conf.
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
};
createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  if (path === '/app') { response.writeHead(308, { Location: '/app/' }); response.end(); return; }
  try {
    const name = path.endsWith('/') ? path + 'index.html' : path, body = await readFile(join(root, name));
    response.writeHead(200, { ...security, 'Content-Type': types[extname(name)] ?? 'application/octet-stream',
      'Cache-Control': /^\/(_expo\/static|assets)\//.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache' });
    response.end(body);
  } catch { response.writeHead(404, security); response.end(); }
}).listen(port, 'localhost', function () { console.log(String(this.address().port)); });
