import type { Actor } from '../../../shared/application/actor.js';
import type { DisplayNames, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  GENESIS_HASH,
  computeHash,
  findPersonalDataKeys,
  highestStaffRole,
  verifyRows,
  type ActorRole,
  type ChainPosition,
} from '../domain/audit-chain.js';

import type { AuditFilters, AuditRepository, StoredAuditRow } from './ports.js';

// The audit log (PP1.2-S01, TRS-06): every staff and system action is recorded inside the
// transaction that performs it, so the action and its entry commit or roll back together.

export type AuditEntry = {
  /** A signed-in staff member, or 'system' for the CLI and jobs (D-251 A-2). */
  actor: Actor | 'system';
  /** `<domain>.<object>.<verb>`, e.g. `user.roles.set`. */
  action: string;
  targetType: string;
  targetId: string;
  reason?: string;
  /** Non-personal values only: IDs, codes, counts (D-251 A-3). */
  metadata?: Record<string, unknown>;
  /**
   * A regular member's project-level action (team roles and ownership, PP1.7, A-5): recorded
   * with the role `member` when the actor holds no staff role.
   */
  memberAction?: boolean;
};

export type AuditListItem = {
  seq: string;
  createdAt: string;
  actor: { id: string; displayName: string | null } | null;
  actorRole: string;
  action: string;
  target: { type: string; id: string; label: string | null };
  reason: string | null;
  metadata: unknown;
};

export type ChainCheck = { valid: boolean; firstBrokenSeq?: string; checkedCount: number };

const ACTION = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){2,}$/;
const VERIFY_BATCH = 1_000;

export class AuditService {
  constructor(
    private readonly deps: {
      audit: AuditRepository;
      names: DisplayNames;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  /**
   * Takes the chain-head lock now, for the rest of `tx` (PP1.2-S02). Staff mutations whose checks
   * must not race (e.g. the last-admin guard) call it before reading; record() then reuses it.
   */
  async lockForWrite(tx: Tx): Promise<void> {
    await this.deps.audit.lockHead(tx, this.deps.clock.now());
  }

  async record(tx: Tx, entry: AuditEntry): Promise<{ seq: bigint }> {
    const { actorId, actorRole } = this.actorOf(entry.actor, entry.memberAction === true);
    if (!ACTION.test(entry.action)) throw new Error(`Invalid audit action "${entry.action}"`);
    const metadata = entry.metadata ?? {};
    const personal = findPersonalDataKeys(metadata);
    if (personal.length > 0) {
      throw new Error(`Audit metadata must not hold personal data: ${personal.join(', ')}`);
    }
    const now = this.deps.clock.now();
    const head = await this.deps.audit.lockHead(tx, now);
    const row = {
      id: this.deps.newId(),
      seq: head.seq + 1n,
      actorId,
      actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      reason: entry.reason ?? null,
      metadata,
      createdAt: now,
      prevHash: head.hash,
    };
    const stored: StoredAuditRow = { ...row, hash: computeHash(head.hash, row) };
    await this.deps.audit.append(tx, stored);
    return { seq: stored.seq };
  }

  /** Re-checks every entry in batches, then that the head points at the newest one. */
  async verifyChain(): Promise<ChainCheck> {
    let position: ChainPosition = { seq: 0n, hash: GENESIS_HASH };
    let checkedCount = 0;
    for (;;) {
      const rows = await this.deps.audit.readAfter(position.seq, VERIFY_BATCH);
      const verdict = verifyRows(rows, position);
      if (!verdict.valid) {
        // The rows before the broken one were fine.
        const intact = rows.findIndex((row) => row.seq === verdict.firstBrokenSeq);
        return {
          valid: false,
          firstBrokenSeq: verdict.firstBrokenSeq.toString(),
          checkedCount: checkedCount + intact,
        };
      }
      checkedCount += rows.length;
      const last = rows.at(-1);
      if (last) position = { seq: last.seq, hash: last.hash };
      if (rows.length < VERIFY_BATCH) break;
    }
    const head = await this.deps.audit.head();
    if (head.seq !== position.seq || head.hash !== position.hash) {
      // The newest rows were deleted (or the head was moved): the break is at the head's seq.
      const broken = head.seq > position.seq ? head.seq : position.seq;
      return { valid: false, firstBrokenSeq: broken.toString(), checkedCount };
    }
    return { valid: true, checkedCount };
  }

  /** How many entries are about the user and how many the user made (PP1.2-S02). */
  countsForUser(userId: string): Promise<{ onUser: number; byUser: number }> {
    return this.deps.audit.countsForUser(userId);
  }

  async list(
    filters: AuditFilters,
    beforeSeq: bigint | undefined,
    limit: number,
  ): Promise<{ items: AuditListItem[]; nextBeforeSeq: bigint | null }> {
    const rows = await this.deps.audit.list(filters, beforeSeq, limit + 1);
    const pageRows = rows.slice(0, limit);
    // Names are looked up now, never stored (D-251 A-4); a deleted profile gives null.
    const ids = new Set<string>();
    for (const row of pageRows) {
      if (row.actorId) ids.add(row.actorId);
      if (row.targetType === 'user') ids.add(row.targetId);
    }
    const names = await this.deps.names.lookup([...ids]);
    const items = pageRows.map((row) => ({
      seq: row.seq.toString(),
      createdAt: row.createdAt.toISOString(),
      actor: row.actorId ? { id: row.actorId, displayName: names.get(row.actorId) ?? null } : null,
      actorRole: row.actorRole,
      action: row.action,
      target: {
        type: row.targetType,
        id: row.targetId,
        label: row.targetType === 'user' ? (names.get(row.targetId) ?? null) : null,
      },
      reason: row.reason,
      metadata: row.metadata,
    }));
    const last = pageRows.at(-1);
    return { items, nextBeforeSeq: rows.length > limit && last ? last.seq : null };
  }

  private actorOf(
    actor: Actor | 'system',
    memberAction: boolean,
  ): { actorId: string | null; actorRole: ActorRole } {
    if (actor === 'system') return { actorId: null, actorRole: 'system' };
    const role = highestStaffRole(actor.roles) ?? (memberAction ? 'member' : null);
    if (!actor.userId || !role) throw new Error('Only staff or the system can be audit actors');
    return { actorId: actor.userId, actorRole: role };
  }
}
