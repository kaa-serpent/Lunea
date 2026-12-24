import type { DataSnapshot } from '../contracts';
import { BackupError } from './codec';
import { runJob, type Job, type JobResult, type Reply } from './jobs';

export interface WorkerLike {
  postMessage(job: Job): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<Reply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}
const READY_MS = 10_000, JOB_MS = 120_000;

function spawnWorker(): WorkerLike {
  // Metro resolves this call to the hashed URL of a separate script. `new Worker(new URL(...))` would go
  // through an Expo helper that uses a blob: URL on cross-origin isolated pages, which the CSP forbids.
  const url = (require as unknown as { unstable_resolveWorker(path: string): string }).unstable_resolveWorker('./backup.worker');
  return new Worker(url) as unknown as WorkerLike;
}

/**
 * One worker per job: ending it releases the 64 MiB of Argon2id along with the key and the phrase it held.
 * A worker that cannot start (blocked, missing file) falls back to the main thread; a job that fails is not retried.
 */
export function createRunner(spawn: () => WorkerLike = spawnWorker, fallback: (job: Job) => Promise<JobResult> = runJob, readyMs = READY_MS, jobMs = JOB_MS) {
  const onMainThread = async (job: Job) => {
    await new Promise(resolve => setTimeout(resolve, 50)); // Lets the waiting message appear before the freeze.
    return fallback(job);
  };
  return function run(job: Job): Promise<JobResult> {
    let worker: WorkerLike;
    try { worker = spawn(); } catch { return onMainThread(job); }
    return new Promise((resolve, reject) => {
      let started = false;
      const end = (settle: () => void) => { clearTimeout(timer); worker.onmessage = worker.onerror = null; worker.terminate(); settle(); };
      const unavailable = () => end(() => { onMainThread(job).then(resolve, reject); });
      const interrupted = () => end(() => reject(new Error('L’opération a été interrompue. Réessayez.')));
      let timer = setTimeout(unavailable, readyMs);
      worker.onerror = event => { event.preventDefault?.(); if (started) interrupted(); else unavailable(); };
      worker.onmessage = ({ data }) => {
        if (data.type === 'ready') {
          started = true;
          clearTimeout(timer);
          timer = setTimeout(interrupted, jobMs);
          worker.postMessage(job);
        } else if (data.type === 'done') end(() => resolve(data.result));
        else end(() => reject(data.code ? new BackupError(data.code, data.message) : new Error(data.message)));
      };
    });
  };
}
const run = createRunner();

/**
 * Argon2id v1.3 with the fixed costs of `.lunea` v1 (3 passes, 64 MiB), off the main thread.
 * The salt is 16 bytes, the key 32. The caller normalizes the phrase (NFC, then UTF-8) and wipes its own buffers.
 */
export const deriveKey = (password: Uint8Array, salt: Uint8Array) => run({ op: 'derive', password, salt }) as Promise<Uint8Array>;
export const exportSnapshot = (snapshot: DataSnapshot, passphrase: string) => run({ op: 'encrypt', snapshot, passphrase }) as Promise<string>;
export const decryptBackup = (text: string, passphrase: string) => run({ op: 'decrypt', text, passphrase }) as Promise<DataSnapshot>;
