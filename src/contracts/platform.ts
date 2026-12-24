import type { JournalRepository } from './index';

/** empty: first use; unreadable: stored data exists but must never be replaced silently. */
export type VaultState = 'empty' | 'open' | 'locked' | 'unreadable';
export interface Vault {
  state(): Promise<VaultState>;
  /** Rejects when the journal is locked or unreadable. */
  open(): Promise<JournalRepository>;
  unlock(phrase: string): Promise<JournalRepository>;
  lock(): void;
  enableLock(phrase: string): Promise<void>;
  disableLock(phrase: string): Promise<void>;
  /** Swaps the phrase and the data key at once: the journal is never stored unprotected. */
  changePhrase(current: string, next: string): Promise<void>;
  /** True only when the journal is unreadable and its previous generation is intact and can be decrypted now. */
  canRecover(): Promise<boolean>;
  /** Makes the previous generation the current one, losing the last save. Rejects without writing when canRecover() is false. */
  recoverPrevious(): Promise<JournalRepository>;
  /** Destroys a journal whose phrase is lost. The interface asks for confirmation twice first. */
  eraseForgotten(): Promise<void>;
  /** Seals an unsaved draft with the key in use when this is called, even if the journal locks before the write. */
  draftWriter(): (text: string) => Promise<void>;
  /** Null without a readable draft. Any change of key or erasure removes the draft. */
  readDraft(): Promise<string | null>;
  discardDraft(): Promise<void>;
  /** Another tab changed the journal. Returns the unsubscribe function. */
  onExternalChange(listener: () => void): () => void;
}

export interface DialogButton { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }
export type ShowDialog = (title: string, message?: string, buttons?: DialogButton[]) => void;

export interface PickedFile { name: string; text: string }
export interface Files {
  /** Returns null when the person cancels. Checks the size before reading. */
  pick(accept: string, maxBytes: number): Promise<PickedFile | null>;
  save(name: string, mime: string, content: string): Promise<'shared' | 'downloaded' | 'cancelled'>;
}
