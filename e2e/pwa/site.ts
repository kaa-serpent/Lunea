import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A private copy of the site, so that a test can break it, stop it or publish another version. */
export class Site {
  readonly folder = mkdtempSync(join(tmpdir(), 'lunea-'));
  origin = '';
  private server?: ChildProcess;
  constructor() { cpSync('dist', this.folder, { recursive: true }); }
  async start() {
    this.server = spawn(process.execPath, ['scripts/serve-dist.mjs', '0', this.folder]);
    const [port] = await once(this.server.stdout!, 'data');
    this.origin = `http://localhost:${String(port).trim()}`;
  }
  /** Cuts the network for the page and for its service worker alike. */
  async stop() {
    const server = this.server;
    this.server = undefined;
    if (server) { server.kill(); await once(server, 'exit'); }
  }
  /** Publishes a version whose page title changes, as a deployment would. */
  publish(title: string) {
    const page = join(this.folder, 'app/index.html');
    writeFileSync(page, readFileSync(page, 'utf8').replace(/<title>.*<\/title>/, `<title>${title}</title>`));
    execFileSync(process.execPath, ['scripts/build-pwa.mjs', '--sw', this.folder]);
  }
  async remove() { await this.stop(); rmSync(this.folder, { recursive: true }); }
}
