import type { Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';

// Earlier versions for moderators (PP1.8-S04, TRS-03, D-339): every version of a post, an update
// or a comment is kept for 90 days; moderators and admins read them, and each read is written to
// the audit log. When something is reported, its current version is frozen as evidence and is
// kept while the case is open (P1.11 calls `freeze`; until then frozen versions are never purged).

export type RevisionTargetType = 'post' | 'project_update' | 'comment';
export type RevisionView = {
  id: string;
  body: string;
  meta: unknown;
  createdAt: Date;
  frozen: boolean;
};

export interface RevisionReader {
  list(targetType: RevisionTargetType, targetId: string): Promise<RevisionView[]>;
  /** Marks the latest version as evidence for the case; false when there is none. */
  freezeLatest(
    tx: Tx,
    targetType: RevisionTargetType,
    targetId: string,
    caseId: string,
  ): Promise<boolean>;
}

export type Audit = {
  record(
    tx: Tx,
    entry: {
      actor: Actor;
      action: string;
      targetType: string;
      targetId: string;
      metadata?: Record<string, unknown>;
      /** A regular member acting on their own project (audited as a member). */
      memberAction?: boolean;
    },
  ): Promise<unknown>;
};

export class RevisionService {
  constructor(
    private readonly deps: { revisions: RevisionReader; audit: Audit; tx: TransactionRunner },
  ) {}

  /** For moderators and admins (checked by the route); the read is audited first. */
  async listForModerator(actor: Actor, targetType: RevisionTargetType, targetId: string) {
    const versions = await this.deps.revisions.list(targetType, targetId);
    await this.deps.tx.run((t) =>
      this.deps.audit.record(t, {
        actor,
        action: 'content.revisions.view',
        targetType,
        targetId,
        metadata: { versions: versions.length },
      }),
    );
    return versions;
  }

  /** Keeps the current version as evidence for an open case (P1.11). */
  freeze(tx: Tx, targetType: RevisionTargetType, targetId: string, caseId: string) {
    return this.deps.revisions.freezeLatest(tx, targetType, targetId, caseId);
  }
}
