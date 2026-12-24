import sodium from 'libsodium-wrappers-sumo';
import type { DataSnapshot } from '../contracts';
import { BackupError, createBackupCodec, deriveKeySync, type Sodium } from './codec';

/** Slow work, run by the worker or, failing that, on the main thread. */
export type Job =
  | { op: 'derive'; password: Uint8Array; salt: Uint8Array }
  | { op: 'encrypt'; snapshot: DataSnapshot; passphrase: string }
  | { op: 'decrypt'; text: string; passphrase: string };
export type JobResult = Uint8Array | string | DataSnapshot;
/** Error classes do not survive postMessage: only the message and the code travel. */
export type Reply =
  | { type: 'ready' }
  | { type: 'done'; result: JobResult }
  | { type: 'failed'; message: string; code?: BackupError['code'] };

const lib = sodium as unknown as Sodium;
const codec = createBackupCodec(lib);

export async function runJob(job: Job): Promise<JobResult> {
  if (job.op === 'encrypt') return codec.exportSnapshot(job.snapshot, job.passphrase);
  if (job.op === 'decrypt') return codec.decryptBackup(job.text, job.passphrase);
  await lib.ready;
  return deriveKeySync(lib, job.password, job.salt);
}
