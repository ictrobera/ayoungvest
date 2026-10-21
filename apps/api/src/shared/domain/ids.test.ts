import { validate as isUuid, version as uuidVersion } from 'uuid';
import { describe, expect, it } from 'vitest';

import { createIdGenerator, newId } from './ids.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('newId (UUIDv7, D-175)', () => {
  it('produces RFC 9562 version-7 UUIDs (cross-checked with the uuid package)', () => {
    for (let i = 0; i < 100; i++) {
      const id = newId();
      expect(id).toMatch(UUID_V7);
      expect(isUuid(id)).toBe(true);
      expect(uuidVersion(id)).toBe(7);
    }
  });

  it('encodes the millisecond timestamp in the first 48 bits', () => {
    const id = createIdGenerator(() => 0x0192_3456_789a)();
    expect(id.slice(0, 13).replace('-', '')).toBe('01923456789a');
  });

  it('gives 1,000 consecutive IDs that are strictly increasing as strings', () => {
    const ids = Array.from({ length: 1000 }, () => newId());
    for (let i = 1; i < ids.length; i++) expect(ids[i]! > ids[i - 1]!).toBe(true);
  });

  it('keeps IDs increasing within the same millisecond', () => {
    const gen = createIdGenerator(() => 1_000);
    const ids = Array.from({ length: 50 }, () => gen());
    for (let i = 1; i < ids.length; i++) expect(ids[i]! > ids[i - 1]!).toBe(true);
  });

  it('rolls into the next millisecond when the same-millisecond counter overflows', () => {
    const gen = createIdGenerator(() => 5_000);
    const ids = Array.from({ length: 5_000 }, () => gen());
    for (let i = 1; i < ids.length; i++) expect(ids[i]! > ids[i - 1]!).toBe(true);
    const lastMs = parseInt(ids.at(-1)!.slice(0, 13).replace('-', ''), 16);
    expect(lastMs).toBeGreaterThan(5_000);
  });

  it('keeps IDs increasing when the clock goes backwards', () => {
    let now = 10_000;
    const gen = createIdGenerator(() => now);
    const before = gen();
    now = 9_000;
    const after = gen();
    expect(after > before).toBe(true);
  });
});
