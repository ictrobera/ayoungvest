import type { RetentionReviewDto } from '@ayoungvest/shared';

import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { retentionCutoff, type RetentionSettings } from '../domain/retention-rules.js';

// The monthly retention review (PP1.12-S05d; SRS §5.2; D-i): it counts the moderation records
// (cases, reports, actions, appeals) and audit events older than RETENTION_REVIEW_DAYS (3 years),
// stores the counts and audits the run. Nothing is deleted: moderation evidence and the audit log
// are kept until counsel confirms their periods. Admins read the runs and the oldest records.

export type ReviewDeps = {
  repo: {
    countOlder(cutoff: Date): Promise<{ moderation: number; audit: number }>;
    save(
      tx: Tx,
      row: { id: string; ranAt: Date; moderationCount: number; auditCount: number },
    ): Promise<void>;
    runs(
      limit: number,
    ): Promise<{ id: string; ranAt: Date; moderationCount: number; auditCount: number }[]>;
    oldest(): Promise<{ moderation: Date | null; audit: Date | null }>;
  };
  audit: {
    record(
      tx: Tx,
      entry: {
        actor: 'system';
        action: string;
        targetType: string;
        targetId: string;
        metadata: Record<string, unknown>;
      },
    ): Promise<unknown>;
  };
  settings: RetentionSettings;
  tx: TransactionRunner;
  clock: Clock;
  newId: () => string;
};

export class RetentionReviewService {
  constructor(private readonly deps: ReviewDeps) {}

  async run(): Promise<{ moderation: number; audit: number }> {
    const now = this.deps.clock.now();
    const cutoff = retentionCutoff('reviewListing', now, this.deps.settings);
    const counts = await this.deps.repo.countOlder(cutoff);
    const id = this.deps.newId();
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.save(tx, {
        id,
        ranAt: now,
        moderationCount: counts.moderation,
        auditCount: counts.audit,
      });
      await this.deps.audit.record(tx, {
        actor: 'system',
        action: 'privacy.retention.review',
        targetType: 'system',
        targetId: 'retention-review',
        metadata: { runId: id, olderThan: cutoff.toISOString(), ...counts },
      });
    });
    return counts;
  }

  async list(): Promise<RetentionReviewDto> {
    const [runs, oldest] = await Promise.all([this.deps.repo.runs(24), this.deps.repo.oldest()]);
    return {
      reviewDays: this.deps.settings.reviewDays,
      oldestModerationAt: oldest.moderation?.toISOString() ?? null,
      oldestAuditAt: oldest.audit?.toISOString() ?? null,
      runs: runs.map((r) => ({
        id: r.id,
        ranAt: r.ranAt.toISOString(),
        moderationCount: r.moderationCount,
        auditCount: r.auditCount,
      })),
    };
  }
}
