import { describe, expect, it } from 'vitest';

import {
  GENESIS_HASH,
  canonicalJson,
  computeHash,
  findPersonalDataKeys,
  highestStaffRole,
  verifyRows,
  type ChainedRow,
} from './audit-chain.js';

const at = new Date('2026-11-05T08:00:00.123Z');

function chain(count: number): ChainedRow[] {
  const rows: ChainedRow[] = [];
  let prevHash = GENESIS_HASH;
  for (let i = 1; i <= count; i++) {
    const entry = {
      seq: BigInt(i),
      actorId: 'u-admin',
      actorRole: 'admin',
      action: 'user.roles.set',
      targetType: 'user',
      targetId: `u-${i}`,
      reason: `reason ${i}`,
      metadata: { roles: ['member', 'curator'] },
      createdAt: new Date(at.getTime() + i),
    };
    const hash = computeHash(prevHash, entry);
    rows.push({ ...entry, prevHash, hash });
    prevHash = hash;
  }
  return rows;
}

describe('canonicalJson', () => {
  it('sorts keys at every depth and keeps array order (TRS-06)', () => {
    const a = canonicalJson({ b: 1, a: { d: [2, 1], c: null } });
    const b = canonicalJson({ a: { c: null, d: [2, 1] }, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":null,"d":[2,1]},"b":1}');
  });

  it('writes BigInt as a string, dates as ISO with milliseconds, and drops undefined', () => {
    expect(canonicalJson({ seq: 7n, at, gone: undefined })).toBe(
      '{"at":"2026-11-05T08:00:00.123Z","seq":"7"}',
    );
  });
});

describe('computeHash', () => {
  const entry = chain(1)[0]!;

  it('is deterministic and 64 hex characters', () => {
    const again = computeHash(GENESIS_HASH, {
      ...entry,
      metadata: { roles: ['member', 'curator'] },
    });
    expect(again).toBe(entry.hash);
    expect(entry.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each([
    ['seq', { seq: 2n }],
    ['actorId', { actorId: 'u-other' }],
    ['actorRole', { actorRole: 'moderator' }], // D-251 A-1: the role is covered too
    ['action', { action: 'user.roles.unset' }],
    ['targetType', { targetType: 'project' }],
    ['targetId', { targetId: 'u-x' }],
    ['reason', { reason: 'edited' }],
    ['metadata', { metadata: { roles: ['member'] } }],
    ['createdAt', { createdAt: new Date(at.getTime() + 5) }],
  ])('changes when %s changes', (_field, change) => {
    expect(computeHash(GENESIS_HASH, { ...entry, ...change })).not.toBe(entry.hash);
  });

  it('changes with the previous hash', () => {
    expect(computeHash('1'.repeat(64), entry)).not.toBe(entry.hash);
  });
});

describe('verifyRows', () => {
  it('accepts an intact chain', () => {
    expect(verifyRows(chain(5), { seq: 0n, hash: GENESIS_HASH })).toEqual({ valid: true });
  });

  it('reports an edited row', () => {
    const rows = chain(5);
    rows[2] = { ...rows[2]!, reason: 'rewritten' };
    expect(verifyRows(rows, { seq: 0n, hash: GENESIS_HASH })).toEqual({
      valid: false,
      firstBrokenSeq: 3n,
    });
  });

  it('reports a gap after a deleted row at the next seq', () => {
    const rows = chain(5);
    rows.splice(2, 1);
    expect(verifyRows(rows, { seq: 0n, hash: GENESIS_HASH })).toEqual({
      valid: false,
      firstBrokenSeq: 4n,
    });
  });

  it('reports a row whose stored hash was replaced', () => {
    const rows = chain(3);
    rows[1] = { ...rows[1]!, hash: '0'.repeat(64) };
    expect(verifyRows(rows, { seq: 0n, hash: GENESIS_HASH }).firstBrokenSeq).toBe(2n);
  });

  it('continues from a batch boundary', () => {
    const rows = chain(6);
    const first = verifyRows(rows.slice(0, 3), { seq: 0n, hash: GENESIS_HASH });
    expect(first.valid).toBe(true);
    const last = rows[2]!;
    expect(verifyRows(rows.slice(3), { seq: last.seq, hash: last.hash })).toEqual({ valid: true });
  });
});

describe('findPersonalDataKeys (D-251 A-3)', () => {
  it('finds the four personal-data keys at any depth', () => {
    expect(
      findPersonalDataKeys({
        roles: ['admin'],
        before: { email: 'x' },
        list: [{ displayName: 'y' }, { ok: 1 }],
        name: 'z',
        nested: { deeper: { phone: '1' } },
      }),
    ).toEqual(['before.email', 'list.0.displayName', 'name', 'nested.deeper.phone']);
  });

  it('accepts IDs and non-personal values', () => {
    expect(findPersonalDataKeys({ roles: ['member'], eventIds: ['e1'], count: 2 })).toEqual([]);
  });
});

describe('highestStaffRole (D-251 A-2)', () => {
  it.each([
    [['member', 'curator', 'admin', 'moderator'], 'admin'],
    [['member', 'curator', 'moderator'], 'moderator'],
    [['curator', 'member'], 'curator'],
    [['member'], null],
  ])('%j → %s', (roles, expected) => {
    expect(highestStaffRole(roles)).toBe(expected);
  });
});
