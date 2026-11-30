import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  retentionCutoffs,
  type RetentionRule,
  type RetentionSettings,
} from '../domain/retention-rules.js';

// The nightly retention run (PP1.12-S05c; SRS §5.2; D-i, D-549): each rule removes what is past its
// cutoff, in a bounded batch, and the run is audited with the counts. Rules already kept by their
// own jobs are not repeated here: notifications (90/365 days), project purges, content revisions,
// email-invite and search-abuse logs, and the export files (S04b). The monthly review (S05d) deletes
// nothing.

export type RetentionStep = {
  rule: Exclude<RetentionRule, 'reviewListing'>;
  /** Removes what is older than the cutoff; returns counts by what was removed. */
  run(cutoff: Date): Promise<Record<string, number>>;
};

export type RetentionDeps = {
  steps: RetentionStep[];
  settings: RetentionSettings;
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
  tx: TransactionRunner;
  clock: Clock;
};

export class RetentionService {
  constructor(private readonly deps: RetentionDeps) {}

  async run(): Promise<Record<string, number>> {
    const now = this.deps.clock.now();
    const cutoffs = retentionCutoffs(now, this.deps.settings);
    const counts: Record<string, number> = {};
    for (const step of this.deps.steps) {
      for (const [what, n] of Object.entries(await step.run(cutoffs[step.rule]))) {
        counts[what] = n;
      }
    }
    await this.deps.tx.run((tx) =>
      this.deps.audit.record(tx, {
        actor: 'system',
        action: 'privacy.retention.run',
        targetType: 'system',
        targetId: 'retention',
        metadata: { counts, at: now.toISOString() },
      }),
    );
    return counts;
  }
}
