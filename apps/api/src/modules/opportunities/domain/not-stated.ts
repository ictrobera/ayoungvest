import type { FieldView } from '@ayoungvest/shared';

// OPP-04 (PP1.10-S01b, D-422): every optional field reaches the reader as a value, "Not stated by
// source" or "Unconfirmed — check the source", never blank or guessed. A missing value stays
// "not stated" even if a curator had marked it unconfirmed.

export function fieldView<T extends string | readonly string[]>(
  value: T | null,
  unconfirmed: boolean,
): FieldView<T> {
  const empty =
    value === null || (typeof value === 'string' ? value.trim() === '' : value.length === 0);
  if (empty) return { state: 'not_stated', value: null };
  return unconfirmed ? { state: 'unconfirmed', value } : { state: 'stated', value };
}
