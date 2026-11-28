import type { DisplayNames, TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';

import type { SignedIn } from './ports.js';

// IP blocks and account search restrictions (PP1.11-S05c; P1.9 commitment; D-447, D-489): admins
// keep a hashed IP or an account out of search for a while, every change audited. Search answers
// them 403 SEARCH_RESTRICTED with a generic message; nobody is notified.

export type IpBlockRow = { ipHash: string; until: Date; reason: string; createdAt: Date };
export type RestrictionRow = { userId: string; until: Date; reason: string; createdAt: Date };

export interface SearchBlockRepository {
  setIpBlock(tx: Tx, row: IpBlockRow & { createdBy: string }): Promise<void>;
  liftIpBlock(tx: Tx, ipHash: string): Promise<boolean>;
  setRestriction(tx: Tx, row: RestrictionRow & { createdBy: string }): Promise<void>;
  liftRestriction(tx: Tx, userId: string): Promise<boolean>;
  userExists(userId: string): Promise<boolean>;
  active(now: Date): Promise<{ ipBlocks: IpBlockRow[]; restrictions: RestrictionRow[] }>;
  isBlocked(userId: string | null, ipHash: string, now: Date): Promise<boolean>;
}

const HOUR_MS = 3_600_000;

export class SearchBlocksService {
  constructor(
    private readonly deps: {
      blocks: SearchBlockRepository;
      audit: Pick<AuditService, 'record'>;
      tx: TransactionRunner;
      clock: Clock;
      names: DisplayNames;
      limits: { defaultIpHours: number; maxIpHours: number; maxRestrictionDays: number };
    },
  ) {}

  isBlocked(userId: string | null, ipHash: string) {
    return this.deps.blocks.isBlocked(userId, ipHash, this.deps.clock.now());
  }

  /** In force, with each restricted account's display name (S09c). */
  async active() {
    const found = await this.deps.blocks.active(this.deps.clock.now());
    const names = await this.deps.names.lookup(found.restrictions.map((r) => r.userId));
    return {
      ipBlocks: found.ipBlocks,
      restrictions: found.restrictions.map((r) => ({
        ...r,
        displayName: names.get(r.userId) ?? null,
      })),
    };
  }

  async blockIp(
    admin: SignedIn,
    input: { ipHash: string; hours?: number | undefined; reason: string },
  ) {
    const { limits } = this.deps;
    const hours = input.hours ?? limits.defaultIpHours;
    if (hours < 1 || hours > limits.maxIpHours) {
      throw new ValidationError({ hours: ['OUT_OF_RANGE'] });
    }
    const now = this.deps.clock.now();
    const until = new Date(now.getTime() + hours * HOUR_MS);
    await this.deps.tx.run(async (tx) => {
      await this.deps.blocks.setIpBlock(tx, {
        ...input,
        until,
        createdAt: now,
        createdBy: admin.userId,
      });
      await this.audit(tx, admin, 'ip_block.set', 'ip', input.ipHash, input.reason, { hours });
    });
    return { until };
  }

  async liftIp(admin: SignedIn, ipHash: string, reason: string) {
    await this.deps.tx.run(async (tx) => {
      if (!(await this.deps.blocks.liftIpBlock(tx, ipHash))) throw new NotFoundError();
      await this.audit(tx, admin, 'ip_block.lift', 'ip', ipHash, reason);
    });
  }

  async restrict(admin: SignedIn, userId: string, input: { until: string; reason: string }) {
    if (!(await this.deps.blocks.userExists(userId))) throw new NotFoundError();
    const now = this.deps.clock.now();
    const until = new Date(input.until);
    const max = now.getTime() + this.deps.limits.maxRestrictionDays * 24 * HOUR_MS;
    if (until <= now || until.getTime() > max)
      throw new ValidationError({ until: ['OUT_OF_RANGE'] });
    await this.deps.tx.run(async (tx) => {
      await this.deps.blocks.setRestriction(tx, {
        userId,
        until,
        reason: input.reason,
        createdAt: now,
        createdBy: admin.userId,
      });
      await this.audit(tx, admin, 'search_restriction.set', 'user', userId, input.reason, {
        until: until.toISOString(),
      });
    });
  }

  async lift(admin: SignedIn, userId: string, reason: string) {
    await this.deps.tx.run(async (tx) => {
      if (!(await this.deps.blocks.liftRestriction(tx, userId))) throw new NotFoundError();
      await this.audit(tx, admin, 'search_restriction.lift', 'user', userId, reason);
    });
  }

  private audit(
    tx: Tx,
    admin: SignedIn,
    action: string,
    targetType: string,
    targetId: string,
    reason: string,
    metadata: Record<string, unknown> = {},
  ) {
    return this.deps.audit.record(tx, {
      actor: admin,
      action: `moderation.${action}`,
      targetType,
      targetId,
      reason,
      metadata,
    });
  }
}
