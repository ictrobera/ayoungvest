import { ENTRY_TYPES, type EntryType } from '@ayoungvest/shared';

import {
  NotFoundError,
  ValidationError,
  type FieldErrors,
} from '../../../shared/application/errors.js';
import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';

// Profile entries (PP1.3-S05, PRF-02): owners add, edit, delete and reorder their experience,
// education and publication entries. Every change runs in a transaction that first locks the
// owner's profile row, so the caps hold under concurrent requests and positions stay 0..n-1.
// Someone else's entry is "not found" (404), never "forbidden".

export type Entry = { id: string } & Record<string, unknown>;

export interface EntryRepository {
  /** Locks the owner's profile row for the rest of `tx` (a row lock; concurrent writers wait). */
  lockOwner(tx: Tx, userId: string): Promise<void>;
  /** The owner's entry ids in display order. */
  ids(tx: Tx, type: EntryType, userId: string): Promise<string[]>;
  find(tx: Tx, type: EntryType, userId: string, id: string): Promise<Entry | null>;
  create(tx: Tx, type: EntryType, entry: Entry, userId: string, position: number): Promise<Entry>;
  update(tx: Tx, type: EntryType, id: string, data: Record<string, unknown>): Promise<Entry>;
  delete(tx: Tx, type: EntryType, id: string): Promise<void>;
  /** Positions follow `ids` (0, 1, 2, …). */
  setOrder(tx: Tx, type: EntryType, ids: readonly string[]): Promise<void>;
}

/** Parses an entry with its type's schema; field errors become a 422 like any other. */
function parse(type: EntryType, input: unknown): Record<string, unknown> {
  const result = ENTRY_TYPES[type].schema.safeParse(input);
  if (result.success) return result.data;
  const fieldErrors: FieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join('.') || 'body';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  throw new ValidationError(fieldErrors);
}

export class ProfileEntriesService {
  constructor(
    private readonly deps: { entries: EntryRepository; tx: TransactionRunner; newId: () => string },
  ) {}

  create(userId: string, type: EntryType, input: unknown): Promise<Entry> {
    const data = parse(type, input);
    return this.deps.tx.run(async (tx) => {
      await this.deps.entries.lockOwner(tx, userId);
      const ids = await this.deps.entries.ids(tx, type, userId);
      const { max } = ENTRY_TYPES[type];
      if (ids.length >= max) throw new ValidationError({ [type]: [`limit:${type}:${max}`] });
      const entry = { ...data, id: this.deps.newId() };
      return this.deps.entries.create(tx, type, entry, userId, ids.length);
    });
  }

  /** Merges the fields given into the stored entry; the result must be valid as a whole. */
  update(
    userId: string,
    type: EntryType,
    id: string,
    patch: Record<string, unknown>,
  ): Promise<Entry> {
    return this.deps.tx.run(async (tx) => {
      await this.deps.entries.lockOwner(tx, userId);
      const stored = await this.deps.entries.find(tx, type, userId, id);
      if (!stored) throw new NotFoundError('ENTRY_NOT_FOUND');
      // The stored id isn't an editable field: re-check the merged fields without it.
      const current: Record<string, unknown> = { ...stored };
      delete current.id;
      const data = parse(type, { ...current, ...patch });
      return this.deps.entries.update(tx, type, id, data);
    });
  }

  delete(userId: string, type: EntryType, id: string): Promise<void> {
    return this.deps.tx.run(async (tx) => {
      await this.deps.entries.lockOwner(tx, userId);
      const ids = await this.deps.entries.ids(tx, type, userId);
      if (!ids.includes(id)) throw new NotFoundError('ENTRY_NOT_FOUND');
      await this.deps.entries.delete(tx, type, id);
      await this.deps.entries.setOrder(
        tx,
        type,
        ids.filter((other) => other !== id),
      );
    });
  }

  /** `ids` must be exactly the owner's entries, each once (a foreign or missing id → 422). */
  reorder(userId: string, type: EntryType, ids: readonly string[]): Promise<void> {
    return this.deps.tx.run(async (tx) => {
      await this.deps.entries.lockOwner(tx, userId);
      const current = await this.deps.entries.ids(tx, type, userId);
      const same =
        ids.length === current.length &&
        new Set(ids).size === ids.length &&
        ids.every((id) => current.includes(id));
      if (!same) throw new ValidationError({ ids: ['ORDER_MISMATCH'] });
      await this.deps.entries.setOrder(tx, type, ids);
    });
  }
}
