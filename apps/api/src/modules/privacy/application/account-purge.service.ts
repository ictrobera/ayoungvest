import type { TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { pseudonymFor } from '../domain/pseudonym.js';

import { orderedEraserEntries } from './deletion-plan.registry.js';

// Account deletion, last part (PP1.12-S03c; PRF-08; D-f, A-4, D-535, D-537): a sweep every 15
// minutes sends the reminder DELETION_REMINDER_HOURS before the purge (with a fresh cancel link,
// the newest wins) and purges every deletion past its date. The purge runs each module's eraser in
// order, one transaction per module, and records each finished module, so after a failure the next
// sweep resumes where it stopped. The final email goes to the address read before the identity
// step empties it, kept only in that email job (A-4). Audited as the system.

export type DueDeletion = {
  id: string;
  userId: string;
  purgeAfter: Date;
  selection: string[];
  purgedModules: string[];
};

export type PurgeDeps = {
  repo: {
    dueReminders(
      now: Date,
      reminderHours: number,
    ): Promise<{ id: string; userId: string; purgeAfter: Date }[]>;
    markReminded(id: string, cancelTokenHash: string, at: Date): Promise<void>;
    duePurges(now: Date): Promise<DueDeletion[]>;
    markModuleDone(tx: Tx, id: string, module: string): Promise<void>;
    markPurged(tx: Tx, id: string, at: Date): Promise<void>;
    emailOf(userId: string): Promise<{ to: string; locale: string } | null>;
    /** The account with this (normalized) email that has not been purged, or null. */
    accountByEmail(email: string): Promise<{ id: string } | null>;
    /**
     * The account's deletion, due now: the open request or schedule a restore brought back, or a
     * new one when the restore has none (the request was made after the backup).
     */
    dueNow(tx: Tx, row: { id: string; userId: string; at: Date }): Promise<DueDeletion>;
  };
  newId(): string;
  newToken(): { raw: string; hash: string };
  audit: {
    record(
      tx: Tx,
      entry: {
        actor: 'system';
        action: string;
        targetType: string;
        targetId: string;
        metadata?: Record<string, unknown>;
      },
    ): Promise<unknown>;
  };
  sendReminder(userId: string, vars: Record<string, string>, idempotencyKey: string): Promise<void>;
  /** The final email, to the address read before the account was emptied (A-4). */
  sendFinal(to: string, locale: string, idempotencyKey: string): Promise<void>;
  tx: TransactionRunner;
  clock: Clock;
  pseudonymSecret: string;
  reminderHours: number;
  appOrigin: string;
};

/** The step that empties the account's email; the final email is enqueued just before it. */
const EMAIL_STEP = 'identity';
const emailDate = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export class AccountPurgeService {
  constructor(private readonly deps: PurgeDeps) {}

  /** One sweep: reminders first, then the purges that are due. */
  async sweep(): Promise<{ reminded: number; purged: number }> {
    const now = this.deps.clock.now();
    let reminded = 0;
    for (const due of await this.deps.repo.dueReminders(now, this.deps.reminderHours)) {
      const cancel = this.deps.newToken();
      await this.deps.repo.markReminded(due.id, cancel.hash, now);
      await this.deps.sendReminder(
        due.userId,
        {
          purgeDate: emailDate.format(due.purgeAfter),
          cancelUrl: `${this.deps.appOrigin}/account/delete-cancel?token=${cancel.raw}`,
        },
        `deletion-reminder-${due.id}`,
      );
      reminded += 1;
    }
    let purged = 0;
    for (const deletion of await this.deps.repo.duePurges(now)) {
      await this.purge(deletion);
      purged += 1;
    }
    return { reminded, purged };
  }

  /**
   * Deletes again an account a restore brought back after its owner deleted it (PP1.14-Y9,
   * D-682; restore.md A4): due at once, purged now, with no email (the member already had theirs),
   * audited as the system with the operator's note. Returns false when no such account is left.
   */
  /** The not-yet-purged account with this normalized email (a dry run of the redo). */
  accountFor(email: string): Promise<{ id: string } | null> {
    return this.deps.repo.accountByEmail(email);
  }

  async redeleteAfterRestore(email: string, operator: string): Promise<boolean> {
    const account = await this.deps.repo.accountByEmail(email);
    if (!account) return false;
    const now = this.deps.clock.now();
    const deletion = await this.deps.tx.run(async (tx) => {
      const due = await this.deps.repo.dueNow(tx, {
        id: this.deps.newId(),
        userId: account.id,
        at: now,
      });
      await this.deps.audit.record(tx, {
        actor: 'system',
        action: 'account.deletion.restore_redo',
        targetType: 'user',
        targetId: account.id,
        metadata: { deletionId: due.id, operator },
      });
      return due;
    });
    await this.purge(deletion, { quiet: true });
    return true;
  }

  /**
   * Runs every eraser not yet finished for this deletion, then marks it purged. `quiet` sends no
   * final email (a deletion redone after a restore, D-682).
   */
  async purge(deletion: DueDeletion, { quiet = false } = {}): Promise<void> {
    const now = this.deps.clock.now();
    const done = new Set(deletion.purgedModules);
    const options = {
      pseudonym: pseudonymFor(deletion.userId, this.deps.pseudonymSecret),
      selectedUpdateIds: deletion.selection,
      now,
    };
    for (const [name, eraser] of orderedEraserEntries()) {
      if (done.has(name)) continue;
      if (name === EMAIL_STEP && !quiet) {
        const address = await this.deps.repo.emailOf(deletion.userId);
        if (address) {
          await this.deps.sendFinal(address.to, address.locale, `deletion-final-${deletion.id}`);
        }
      }
      await this.deps.tx.run(async (tx) => {
        await eraser.erase(tx, deletion.userId, options);
        await this.deps.repo.markModuleDone(tx, deletion.id, name);
      });
    }
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.markPurged(tx, deletion.id, now);
      await this.deps.audit.record(tx, {
        actor: 'system',
        action: 'account.deletion.purge',
        targetType: 'user',
        targetId: deletion.userId,
        metadata: { deletionId: deletion.id },
      });
    });
  }
}
