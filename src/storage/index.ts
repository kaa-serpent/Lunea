import type { DataSnapshot } from '../contracts';
import type { Vault } from '../contracts/platform';
import { createRepository, emptySnapshot, type StateStore } from './repository';

// TODO(lot B): in-memory only, everything is lost on reload. Must be replaced before any deployment.
function memoryStore(): StateStore {
  let revision = 0, text = JSON.stringify(emptySnapshot());
  const write = (data: DataSnapshot) => { revision += 1; text = JSON.stringify(data); };
  return {
    read: async () => ({ revision, data: JSON.parse(text) }),
    replace: async (expected, data) => {
      if (expected !== revision) throw new Error('Le journal a changé dans une autre fenêtre.');
      write(data);
    },
    erase: async data => write(data),
  };
}

const repository = createRepository(memoryStore());
const pending = async (): Promise<never> => { throw new Error('Le verrouillage n’est pas encore disponible dans cette version web.'); };
export const vault: Vault = {
  state: async () => 'open',
  open: async () => repository,
  unlock: pending, enableLock: pending, disableLock: pending, eraseForgotten: pending,
  lock: () => {},
  onExternalChange: () => () => {},
};
