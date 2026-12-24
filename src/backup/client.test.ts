import { describe, expect, it, vi } from 'vitest';
import { BackupError } from './codec';
import { createRunner, type WorkerLike } from './client';
import type { Job, JobResult, Reply } from './jobs';

const job: Job = { op: 'decrypt', text: 'x', passphrase: 'phrase fictive' };
function fakeWorker() {
  const worker: WorkerLike = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null };
  return { worker, reply: (data: Reply) => worker.onmessage?.({ data } as MessageEvent<Reply>), fail: () => worker.onerror?.({} as ErrorEvent) };
}
const mainThread = () => vi.fn(async (): Promise<JobResult> => 'fil principal');

describe('travail dans un worker', () => {
  it('attend que le worker soit prêt, rend le résultat puis le ferme', async () => {
    const { worker, reply } = fakeWorker(), fallback = mainThread();
    const result = createRunner(() => worker, fallback)(job);
    expect(worker.postMessage).not.toHaveBeenCalled();
    reply({ type: 'ready' });
    expect(worker.postMessage).toHaveBeenCalledWith(job);
    reply({ type: 'done', result: 'ok' });
    expect(await result).toBe('ok');
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
  });
  it('rétablit le type des erreurs de sauvegarde', async () => {
    const { worker, reply } = fakeWorker();
    const result = createRunner(() => worker, mainThread())(job);
    reply({ type: 'ready' });
    reply({ type: 'failed', message: 'Phrase secrète incorrecte', code: 'authentication' });
    const error = await result.catch(e => e);
    expect(error).toBeInstanceOf(BackupError);
    expect(error.code).toBe('authentication');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
  it('se replie sur le fil principal si le worker ne démarre pas', async () => {
    expect(await createRunner(() => { throw new Error('bloqué'); }, mainThread())(job)).toBe('fil principal');
    const broken = fakeWorker(), result = createRunner(() => broken.worker, mainThread())(job);
    broken.fail();
    expect(await result).toBe('fil principal');
    const silent = fakeWorker();
    expect(await createRunner(() => silent.worker, mainThread(), 5)(job)).toBe('fil principal');
    expect(silent.worker.terminate).toHaveBeenCalledOnce();
  });
  it('ne recommence pas un travail interrompu en cours de route', async () => {
    const { worker, reply, fail } = fakeWorker(), fallback = mainThread();
    const crashed = createRunner(() => worker, fallback)(job);
    reply({ type: 'ready' }); fail();
    await expect(crashed).rejects.toThrow('interrompue');
    const stuck = fakeWorker(), late = createRunner(() => stuck.worker, fallback, 1000, 5)(job);
    stuck.reply({ type: 'ready' });
    await expect(late).rejects.toThrow('interrompue');
    expect(fallback).not.toHaveBeenCalled();
  });
});
