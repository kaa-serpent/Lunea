import type { Files } from '../contracts/platform';

const pending = async (): Promise<never> => { throw new Error('Les fichiers ne sont pas encore disponibles dans cette version web.'); };
export const files: Files = { pick: pending, save: pending };
