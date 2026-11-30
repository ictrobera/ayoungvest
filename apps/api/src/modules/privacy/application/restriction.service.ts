import type { PrivacySettingsDto } from '@ayoungvest/shared';

import type { EventPublisher, TransactionRunner, Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { NotFoundError } from '../../../shared/domain/errors.js';

// Processing restriction and privacy switches (PP1.12-S05b; SRS §5.3; LEG-01; A-7; D-547). An admin
// (with the password re-entered) restricts an account: it leaves search, the empty-feed picks and
// people suggestions, and later the metrics (`restrictedIds`); the person is emailed the reason, and
// again when it is lifted. Members switch "Show me in people search" and "Show me in suggestions"
// themselves (both on by default). Each change refreshes the person's search document.

export type RestrictionDeps = {
  repo: {
    userExists(userId: string): Promise<boolean>;
    restriction(userId: string): Promise<{ reason: string; appliedAt: Date } | null>;
    apply(
      tx: Tx,
      row: { userId: string; reason: string; appliedBy: string; appliedAt: Date },
    ): Promise<void>;
    lift(tx: Tx, userId: string): Promise<boolean>;
    settings(userId: string): Promise<Record<string, unknown>>;
    saveSettings(userId: string, change: Record<string, boolean>): Promise<void>;
  };
  audit: { record(tx: Tx, entry: Record<string, unknown> & { actor: Actor }): Promise<unknown> };
  events: EventPublisher;
  sendEmail(
    template: 'applied' | 'lifted',
    userId: string,
    vars: Record<string, string>,
    idempotencyKey: string,
  ): Promise<void>;
  tx: TransactionRunner;
  clock: Clock;
};

const refresh = (events: EventPublisher, tx: Tx, userId: string) =>
  events.publish(tx, { type: 'ProfileUpdated', payload: { userId } });

export class ProcessingRestrictionService {
  constructor(private readonly deps: RestrictionDeps) {}

  async apply(actor: Actor, userId: string, reason: string): Promise<void> {
    if (!(await this.deps.repo.userExists(userId))) throw new NotFoundError();
    const now = this.deps.clock.now();
    await this.deps.tx.run(async (tx) => {
      await this.deps.repo.apply(tx, { userId, reason, appliedBy: actor.userId!, appliedAt: now });
      await this.deps.audit.record(tx, {
        actor,
        action: 'privacy.restriction.apply',
        targetType: 'user',
        targetId: userId,
        metadata: { reason },
      });
      await refresh(this.deps.events, tx, userId);
    });
    await this.deps.sendEmail(
      'applied',
      userId,
      { reason },
      `restriction-${userId}-${now.getTime()}`,
    );
  }

  async lift(actor: Actor, userId: string): Promise<void> {
    const now = this.deps.clock.now();
    const lifted = await this.deps.tx.run(async (tx) => {
      if (!(await this.deps.repo.lift(tx, userId))) return false;
      await this.deps.audit.record(tx, {
        actor,
        action: 'privacy.restriction.lift',
        targetType: 'user',
        targetId: userId,
      });
      await refresh(this.deps.events, tx, userId);
      return true;
    });
    if (!lifted) throw new NotFoundError('RESTRICTION_NOT_FOUND');
    await this.deps.sendEmail(
      'lifted',
      userId,
      {},
      `restriction-lifted-${userId}-${now.getTime()}`,
    );
  }

  /** For the admin user page (S07b): the restriction in force, if any. */
  async status(userId: string): Promise<{ reason: string; appliedAt: string } | null> {
    const row = await this.deps.repo.restriction(userId);
    return row && { reason: row.reason, appliedAt: row.appliedAt.toISOString() };
  }

  /** The person's switches and whether an admin restricted the account. */
  async settings(userId: string): Promise<PrivacySettingsDto> {
    const [settings, restriction] = await Promise.all([
      this.deps.repo.settings(userId),
      this.deps.repo.restriction(userId),
    ]);
    return {
      showInPeopleSearch: settings.showInPeopleSearch !== false,
      showInSuggestions: settings.showInSuggestions !== false,
      processingRestricted: restriction !== null,
    };
  }

  async updateSettings(
    userId: string,
    change: { showInPeopleSearch?: boolean | undefined; showInSuggestions?: boolean | undefined },
  ): Promise<PrivacySettingsDto> {
    const values: Record<string, boolean> = {};
    if (change.showInPeopleSearch !== undefined)
      values.showInPeopleSearch = change.showInPeopleSearch;
    if (change.showInSuggestions !== undefined) values.showInSuggestions = change.showInSuggestions;
    await this.deps.repo.saveSettings(userId, values);
    if ('showInPeopleSearch' in values) {
      await this.deps.tx.run((tx) => refresh(this.deps.events, tx, userId));
    }
    return this.settings(userId);
  }
}
