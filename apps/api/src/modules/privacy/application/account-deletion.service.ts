import type { DeletionPreviewDto, DeletionRequestInput } from '@ayoungvest/shared';

import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { BadRequestError, GoneError } from '../../../shared/domain/errors.js';
import { purgeAfter } from '../domain/retention-rules.js';

import { orderedErasers } from './deletion-plan.registry.js';

// Account deletion, first part (PP1.12-S03a; PRF-08; D-c, D-d, D-f, D-535): the preview, the
// request (after re-authentication) and the email confirmation. Confirming hides the account at
// once (profile, content, search; pending requests withdrawn), ends every session, records the
// withdrawal of the data-hosting consent and schedules the purge DELETION_GRACE_DAYS later; the
// email then carries the single-use cancel link. Second part (S03b; D-537): cancelling by that link
// or from the sign-in answer (after the correct password) restores what the deletion hid and grants
// data hosting again; the newest cancel link wins. S03c purges.

export type DeletionDeps = {
  repo: {
    request(
      tx: Tx,
      row: { id: string; userId: string; selection: string[]; at: Date },
    ): Promise<void>;
    latestRequested(tx: Tx, userId: string): Promise<{ id: string } | null>;
    byCancelHash(tx: Tx, hash: string): Promise<{ id: string; userId: string } | null>;
    scheduledFor(userId: string): Promise<{ id: string; purgeAfter: Date | null } | null>;
    rotateCancel(id: string, hash: string): Promise<void>;
    cancel(tx: Tx, id: string, at: Date): Promise<void>;
    schedule(
      tx: Tx,
      id: string,
      change: { confirmedAt: Date; purgeAfter: Date; cancelTokenHash: string },
    ): Promise<void>;
    sharedUpdates(
      userId: string,
    ): Promise<{ id: string; body: string; createdAt: Date; project: { title: string } }[]>;
    sharedOwned(userId: string): Promise<DeletionPreviewDto['sharedProjects']>;
    underReview(userId: string): Promise<boolean>;
  };
  links: {
    issue(userId: string, now: Date): Promise<string>;
    consume(
      raw: string,
      now: Date,
      tx: Tx,
    ): Promise<{ userId: string } | { problem: 'invalid' | 'expired' }>;
    newToken(): { raw: string; hash: string };
    hashToken(raw: string): string;
    withdrawDataHosting(tx: Tx, userId: string, at: Date): Promise<void>;
    grantDataHosting(tx: Tx, userId: string, at: Date, documentVersion: string): Promise<void>;
  };
  effects: {
    scheduleDeletion(tx: Tx, userId: string): Promise<void>;
    cancelDeletion(tx: Tx, userId: string): Promise<void>;
  };
  /** The current Privacy Notice version (the fresh data-hosting consent on cancel). */
  privacyVersion(): Promise<string | null>;
  audit: {
    record(
      tx: Tx,
      entry: {
        actor: Actor;
        memberAction: true;
        action: string;
        targetType: string;
        targetId: string;
        metadata?: Record<string, unknown>;
      },
    ): Promise<unknown>;
  };
  /** Enqueues one of the deletion emails for the account's current address. */
  sendEmail(
    template: 'confirm' | 'scheduled' | 'cancelled',
    userId: string,
    vars: Record<string, string>,
    idempotencyKey: string,
  ): Promise<void>;
  tx: TransactionRunner;
  clock: Clock;
  newId: () => string;
  graceDays: number;
  appOrigin: string;
};

const EXCERPT = 140;
const emailDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'UTC',
});
/** The person acting on their own account (audited as a member action). */
const self = (userId: string): Actor => ({
  userId,
  roles: [],
  emailVerified: true,
  status: 'active',
});

export class AccountDeletionService {
  constructor(private readonly deps: DeletionDeps) {}

  /** What deleting the account would do (D-c, D-d): read only. */
  async preview(userId: string): Promise<DeletionPreviewDto> {
    const plans = await Promise.all(orderedErasers().map((e) => e.plan(userId)));
    const [updates, sharedProjects, underReview] = await Promise.all([
      this.deps.repo.sharedUpdates(userId),
      this.deps.repo.sharedOwned(userId),
      this.deps.repo.underReview(userId),
    ]);
    return {
      graceDays: this.deps.graceDays,
      soloProjects: plans.flatMap((p) => p.soloProjects ?? []),
      sharedProjects,
      updates: updates.map((u) => ({
        id: u.id,
        projectTitle: u.project.title,
        excerpt: u.body.length > EXCERPT ? `${u.body.slice(0, EXCERPT - 1)}…` : u.body,
        createdAt: u.createdAt.toISOString(),
      })),
      modules: plans.map(({ module, deleted, kept }) => ({ module, deleted, kept })),
      underReview,
    };
  }

  /** The request (after re-authentication): a new one replaces one not yet confirmed. */
  async request(userId: string, input: DeletionRequestInput): Promise<void> {
    const now = this.deps.clock.now();
    const own = (await this.deps.repo.sharedUpdates(userId)).map((u) => u.id);
    const chosen = new Set(input.deleteUpdateIds);
    const selection = input.deleteAllUpdates ? own : own.filter((id) => chosen.has(id));
    const id = this.deps.newId();
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.request(tx, { id, userId, selection, at: now });
      await this.deps.audit.record(tx, {
        actor: self(userId),
        memberAction: true,
        action: 'account.deletion.request',
        targetType: 'user',
        targetId: userId,
        metadata: { deletionId: id, updatesChosen: selection.length },
      });
    });
    const raw = await this.deps.links.issue(userId, now);
    await this.deps.sendEmail(
      'confirm',
      userId,
      {
        confirmUrl: `${this.deps.appOrigin}/account/delete-confirm?token=${raw}`,
        graceDays: String(this.deps.graceDays),
      },
      `deletion-confirm-${id}`,
    );
  }

  /** The email link: the account is hidden at once and the purge scheduled. */
  async confirm(rawToken: string): Promise<{ purgeAfter: string }> {
    const now = this.deps.clock.now();
    const done = await this.deps.tx.run(async (tx) => {
      const link = await this.deps.links.consume(rawToken, now, tx);
      if ('problem' in link) {
        if (link.problem === 'expired') throw new GoneError('TOKEN_EXPIRED');
        throw new BadRequestError('DELETION_LINK_INVALID');
      }
      const deletion = await this.deps.repo.latestRequested(tx, link.userId);
      if (!deletion) throw new BadRequestError('DELETION_NOT_REQUESTED');
      const purge = purgeAfter(now, this.deps.graceDays);
      const cancel = this.deps.links.newToken();
      await this.deps.repo.schedule(tx, deletion.id, {
        confirmedAt: now,
        purgeAfter: purge,
        cancelTokenHash: cancel.hash,
      });
      await this.deps.effects.scheduleDeletion(tx, link.userId);
      await this.deps.links.withdrawDataHosting(tx, link.userId, now);
      await this.deps.audit.record(tx, {
        actor: self(link.userId),
        memberAction: true,
        action: 'account.deletion.confirm',
        targetType: 'user',
        targetId: link.userId,
        metadata: { deletionId: deletion.id, purgeAfter: purge.toISOString() },
      });
      return { userId: link.userId, deletionId: deletion.id, purge, cancelRaw: cancel.raw };
    });
    await this.deps.sendEmail(
      'scheduled',
      done.userId,
      {
        purgeDate: emailDate.format(done.purge),
        cancelUrl: `${this.deps.appOrigin}/account/delete-cancel?token=${done.cancelRaw}`,
      },
      `deletion-scheduled-${done.deletionId}`,
    );
    return { purgeAfter: done.purge.toISOString() };
  }

  /** The cancel link (by email or from the sign-in answer): back to active, as before. */
  async cancel(rawToken: string): Promise<void> {
    const now = this.deps.clock.now();
    const version = (await this.deps.privacyVersion()) ?? '1';
    const userId = await this.deps.tx.run(async (tx) => {
      const deletion = await this.deps.repo.byCancelHash(tx, this.deps.links.hashToken(rawToken));
      if (!deletion) throw new BadRequestError('CANCEL_LINK_INVALID');
      await this.deps.repo.cancel(tx, deletion.id, now);
      await this.deps.effects.cancelDeletion(tx, deletion.userId);
      await this.deps.links.grantDataHosting(tx, deletion.userId, now, version);
      await this.deps.audit.record(tx, {
        actor: self(deletion.userId),
        memberAction: true,
        action: 'account.deletion.cancel',
        targetType: 'user',
        targetId: deletion.userId,
        metadata: { deletionId: deletion.id },
      });
      return deletion.userId;
    });
    await this.deps.sendEmail(
      'cancelled',
      userId,
      {},
      `deletion-cancelled-${userId}-${now.getTime()}`,
    );
  }

  /** For the sign-in answer, after the correct password: the purge date and a fresh cancel token. */
  async signInPrompt(userId: string): Promise<{ purgeAfter: string; cancelToken: string } | null> {
    const deletion = await this.deps.repo.scheduledFor(userId);
    if (!deletion?.purgeAfter) return null;
    const cancel = this.deps.links.newToken();
    await this.deps.repo.rotateCancel(deletion.id, cancel.hash);
    return { purgeAfter: deletion.purgeAfter.toISOString(), cancelToken: cancel.raw };
  }
}
