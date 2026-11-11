import { del, get, set } from 'idb-keyval';

// The copy of unsaved edits kept on this device (PP1.6-S11, UI-05, D-311): written as people type,
// offered back after a crash, a closed tab or time offline, removed once the server has it.
// IndexedDB can be missing (some private windows): then nothing is kept and `available` is false.

export type LocalCopy<T> = { values: T; version: number; at: number };
const key = (projectId: string, section: string) => `project:${projectId}:${section}`;

export const localCopy = {
  available: typeof indexedDB !== 'undefined',
  async read<T>(projectId: string, section: string): Promise<LocalCopy<T> | null> {
    if (!localCopy.available) return null;
    try {
      return (await get<LocalCopy<T>>(key(projectId, section))) ?? null;
    } catch {
      localCopy.available = false;
      return null;
    }
  },
  async write<T>(projectId: string, section: string, copy: LocalCopy<T>): Promise<void> {
    if (!localCopy.available) return;
    try {
      await set(key(projectId, section), copy);
    } catch {
      localCopy.available = false;
    }
  },
  async clear(projectId: string, section: string): Promise<void> {
    if (!localCopy.available) return;
    try {
      await del(key(projectId, section));
    } catch {
      // Nothing to remove, or no storage: either way nothing is kept.
    }
  },
};
