import { createHash } from 'node:crypto';

// Tamper-evident audit chain (PP1.2-S01, TRS-06): each entry's hash covers the previous entry's
// hash and its own fields, so editing, deleting or reordering a stored row breaks the chain.

/** `prevHash` of the first entry: 64 zeros. */
export const GENESIS_HASH = '0'.repeat(64);

export type StaffRole = 'admin' | 'moderator' | 'curator';
/** `member`: a regular user's project-level action, such as a team role change (PP1.7, A-5). */
export type ActorRole = StaffRole | 'system' | 'member';

/** The hashed fields of an entry, in the shape stored in `audit_events`. */
export type ChainEntry = {
  seq: bigint;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  metadata: unknown;
  createdAt: Date;
};

export type ChainedRow = ChainEntry & { prevHash: string; hash: string };

/** The point a verification run starts from: the genesis, or the last row of a previous batch. */
export type ChainPosition = { seq: bigint; hash: string };

export type ChainVerdict = { valid: true } | { valid: false; firstBrokenSeq: bigint };

/**
 * JSON with sorted keys and no whitespace, so the same value always gives the same text. BigInt is
 * written as a string, a Date as ISO-8601 with milliseconds, and undefined properties are dropped.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value))
    return value.map((item) => (item === undefined ? null : normalize(item)));
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item !== undefined) out[key] = normalize(item);
    }
    return out;
  }
  return value;
}

/** SHA-256 (hex) of the previous hash followed by the entry's canonical JSON. */
export function computeHash(prevHash: string, entry: ChainEntry): string {
  const { seq, actorId, actorRole, action, targetType, targetId, reason, metadata, createdAt } =
    entry;
  const body = canonicalJson({
    seq,
    actorId,
    actorRole,
    action,
    targetType,
    targetId,
    reason,
    metadata,
    createdAt,
  });
  return createHash('sha256')
    .update(prevHash + body, 'utf8')
    .digest('hex');
}

/**
 * Checks rows sorted by `seq` that follow `start`: each must have the next seq, link to the
 * previous hash and carry its own correct hash. Reports the first seq that fails.
 */
export function verifyRows(rows: readonly ChainedRow[], start: ChainPosition): ChainVerdict {
  let expectedSeq = start.seq + 1n;
  let prevHash = start.hash;
  for (const row of rows) {
    if (row.seq !== expectedSeq || row.prevHash !== prevHash) {
      return { valid: false, firstBrokenSeq: row.seq };
    }
    if (computeHash(prevHash, row) !== row.hash) return { valid: false, firstBrokenSeq: row.seq };
    prevHash = row.hash;
    expectedSeq += 1n;
  }
  return { valid: true };
}

/** Metadata keys that usually hold personal data; audit entries store IDs only (D-251 A-3). */
const PERSONAL_DATA_KEYS = new Set(['email', 'name', 'displayName', 'phone']);

/** Paths (like `before.email`) of personal-data keys anywhere in the metadata. */
export function findPersonalDataKeys(value: unknown, path: string[] = []): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findPersonalDataKeys(item, [...path, String(i)]));
  }
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, item]) => [
    ...(PERSONAL_DATA_KEYS.has(key) ? [[...path, key].join('.')] : []),
    ...findPersonalDataKeys(item, [...path, key]),
  ]);
}

const STAFF_ORDER: readonly StaffRole[] = ['admin', 'moderator', 'curator'];

/** The actor's highest staff role (admin > moderator > curator), or null for members (A-2). */
export function highestStaffRole(roles: readonly string[]): StaffRole | null {
  return STAFF_ORDER.find((role) => roles.includes(role)) ?? null;
}
