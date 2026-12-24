import { BackupError } from './codec';
import { runJob, type Job, type Reply } from './jobs';

// Metro bundles this file as its own classic script (see client.ts).
const scope = globalThis as unknown as { postMessage(reply: Reply): void; onmessage: ((event: MessageEvent<Job>) => void) | null };

scope.onmessage = event => {
  void runJob(event.data).then(
    result => scope.postMessage({ type: 'done', result }),
    (error: unknown) => scope.postMessage({
      type: 'failed',
      message: error instanceof Error ? error.message : 'Opération impossible.',
      code: error instanceof BackupError ? error.code : undefined,
    }),
  );
};
scope.postMessage({ type: 'ready' });
