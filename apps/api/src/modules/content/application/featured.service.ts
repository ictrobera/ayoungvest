import { limits } from '@ayoungvest/shared';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../shared/application/errors.js';
import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import type { TeamPermission } from '../domain/content.policy.js';

import type { Audit } from './revisions.service.js';

// Featured projects (PP1.8-S12, PRJ-14; D-355). Admins pin up to 10 published Public summary
// projects whose team has not opted out; they show only in new members' empty-feed picks,
// labelled "Featured by the AyoungVest team". Each pin is reviewed again after 30 days. Every pin
// and unpin is audited, and the owner is told when their project is pinned. The owner can opt
// out at any time, which unpins it. A project that stops qualifying is left out when read.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectFeatured: { projectId: string; ownerId: string };
  }
}

const REVIEW_DAYS = 30;

export type FeaturedRow = {
  projectId: string;
  title: string;
  ownerId: string;
  pinnedAt: Date;
  reviewAt: Date;
  /** Still published at Public summary level, not deleted, hidden or opted out. */
  eligible: boolean;
};

export type FeaturedCandidate = {
  ownerId: string;
  status: string;
  visibility: string;
  deleted: boolean;
  hidden: boolean;
  optOut: boolean;
};

export interface FeaturedRepository {
  list(): Promise<FeaturedRow[]>;
  /** Locks the project row; null when there is no such project. */
  candidate(tx: Tx, projectId: string): Promise<FeaturedCandidate | null>;
  count(tx: Tx): Promise<number>;
  /** Pins or renews the pin; true when it was not pinned before. */
  pin(tx: Tx, projectId: string, by: string, at: Date, reviewAt: Date): Promise<boolean>;
  /** True when a pin was removed. */
  unpin(tx: Tx, projectId: string): Promise<boolean>;
  setOptOut(tx: Tx, projectId: string, optOut: boolean): Promise<void>;
}

export class FeaturedService {
  constructor(
    private readonly deps: {
      featured: FeaturedRepository;
      permission: (userId: string, projectId: string) => Promise<TeamPermission>;
      audit: Audit;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
    },
  ) {}

  list(): Promise<FeaturedRow[]> {
    return this.deps.featured.list();
  }

  /** Admins only (checked by the route). Pinning again renews the review date. */
  async pin(actor: Actor, projectId: string) {
    const { featured, audit, events, clock } = this.deps;
    return this.deps.tx.run(async (t) => {
      const project = await featured.candidate(t, projectId);
      if (!project || project.deleted) throw new NotFoundError('PROJECT_NOT_FOUND');
      if (
        project.status !== 'published' ||
        project.visibility !== 'public_summary' ||
        project.hidden ||
        project.optOut
      ) {
        throw new ConflictError('NOT_FEATURABLE');
      }
      const now = clock.now();
      const reviewAt = new Date(now.getTime() + REVIEW_DAYS * 86_400_000);
      const max = limits.content.featuredMax;
      // Counted under the project lock; two admins pinning at once could pass 10 by one.
      const pinned = await featured.count(t);
      const isNew = await featured.pin(t, projectId, actor.userId!, now, reviewAt);
      if (isNew && pinned >= max) throw new ConflictError('FEATURED_FULL', { cap: max });
      await audit.record(t, {
        actor,
        action: 'project.featured.pin',
        targetType: 'project',
        targetId: projectId,
        metadata: { reviewAt: reviewAt.toISOString(), renewed: !isNew },
      });
      if (isNew) {
        await events.publish(t, {
          type: 'ProjectFeatured',
          payload: { projectId, ownerId: project.ownerId },
        });
      }
      return { reviewAt };
    });
  }

  /** Admins only (checked by the route). */
  async unpin(actor: Actor, projectId: string) {
    await this.deps.tx.run(async (t) => {
      if (!(await this.deps.featured.unpin(t, projectId))) {
        throw new NotFoundError('PROJECT_NOT_FOUND');
      }
      await this.deps.audit.record(t, {
        actor,
        action: 'project.featured.unpin',
        targetType: 'project',
        targetId: projectId,
      });
    });
  }

  /** The owner keeps the project out of featured picks (unpinning it) or lets it back in. */
  async setOptOut(actor: Actor, projectId: string, optOut: boolean) {
    const permission = actor.userId ? await this.deps.permission(actor.userId, projectId) : null;
    if (permission === null) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (permission !== 'owner') throw new ForbiddenError();
    await this.deps.tx.run(async (t) => {
      const project = await this.deps.featured.candidate(t, projectId);
      if (!project || project.deleted) throw new NotFoundError('PROJECT_NOT_FOUND');
      await this.deps.featured.setOptOut(t, projectId, optOut);
      const unpinned = optOut && (await this.deps.featured.unpin(t, projectId));
      await this.deps.audit.record(t, {
        actor,
        action: optOut ? 'project.featured.opt_out' : 'project.featured.opt_in',
        targetType: 'project',
        targetId: projectId,
        metadata: { unpinned },
        memberAction: true,
      });
    });
  }
}
