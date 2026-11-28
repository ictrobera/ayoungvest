import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { can, type Permission } from '../domain/project.policy.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';

// Archive, delete and restore (PP1.6-S06, D-i, D-302 A-7). Archived projects are read-only and
// stay visible per their level. Deleting needs the title typed exactly; the project disappears at
// once and the owner can restore it for 30 days (a setting), then the nightly job purges it. The
// team (everyone but whoever acted) is told of archive, delete and restore.

/** `teamIds`: who was on the team at that moment (the notifications go to them). */
export type ProjectTeamEvent = { projectId: string; actorId: string; teamIds: string[] };
type LifecycleEvent =
  'ProjectArchived' | 'ProjectUnarchived' | 'ProjectDeleted' | 'ProjectRestored';

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectArchived: ProjectTeamEvent;
    ProjectUnarchived: ProjectTeamEvent;
    ProjectDeleted: ProjectTeamEvent;
    ProjectRestored: ProjectTeamEvent;
  }
}

const DAY_MS = 86_400_000;

export class ProjectLifecycleService {
  constructor(
    private readonly deps: {
      projects: ProjectRepository;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      restoreDays: number;
    },
  ) {}

  /** Locks the project, checks the permission, runs the step and publishes its event, if any. */
  private async run(
    actor: Actor,
    id: string,
    allowed: (p: Permission | null) => boolean,
    step: (t: Tx, project: ProjectRecord) => Promise<LifecycleEvent | null>,
    /** Delete and restore also work on a project moderators removed (D-465). */
    includeRemoved = false,
  ): Promise<void> {
    const { projects, tx, events } = this.deps;
    await tx.run(async (t) => {
      const project = await projects.lockAndRead(t, id, includeRemoved);
      const permission = project
        ? ((await projects.memberships(actor.userId!, [id])).get(id) ?? null)
        : null;
      if (!project || !permission) throw new NotFoundError('PROJECT_NOT_FOUND');
      if (!allowed(permission)) throw new ForbiddenError();
      const event = await step(t, project);
      if (!event) return;
      const teamIds = await projects.teamIds(t, id);
      await events.publish(t, {
        type: event,
        payload: { projectId: id, actorId: actor.userId!, teamIds },
      });
    });
  }

  archive(actor: Actor, id: string) {
    return this.run(actor, id, can.archive, async (t, p) => {
      if (p.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      if (p.status === 'archived') return null;
      if (p.status !== 'published') throw new ConflictError('PROJECT_NOT_PUBLISHED');
      await this.deps.projects.setPublishState(
        t,
        id,
        { status: 'archived' },
        this.deps.clock.now(),
      );
      return 'ProjectArchived';
    });
  }

  unarchive(actor: Actor, id: string) {
    return this.run(actor, id, can.archive, async (t, p) => {
      if (p.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      if (p.status !== 'archived') return null;
      await this.deps.projects.setPublishState(
        t,
        id,
        { status: 'published' },
        this.deps.clock.now(),
      );
      return 'ProjectUnarchived';
    });
  }

  /** The owner types the title exactly (trimmed, case-sensitive). */
  delete(actor: Actor, id: string, confirmTitle: string) {
    return this.run(
      actor,
      id,
      can.delete,
      async (t, p) => {
        if (p.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
        if (confirmTitle.trim() !== p.title.trim()) {
          throw new ValidationError({ confirmTitle: ['MISMATCH'] }, 'CONFIRMATION_MISMATCH');
        }
        await this.deps.projects.setDeleted(t, id, this.deps.clock.now());
        return 'ProjectDeleted';
      },
      true,
    );
  }

  /** Within the restore window; revisions and everything else come back as they were. */
  restore(actor: Actor, id: string) {
    return this.run(
      actor,
      id,
      can.restore,
      async (t, p) => {
        if (!p.deletedAt) return null;
        const deadline = p.deletedAt.getTime() + this.deps.restoreDays * DAY_MS;
        if (this.deps.clock.now().getTime() > deadline) throw new GoneError('RESTORE_EXPIRED');
        await this.deps.projects.setDeleted(t, id, null);
        return 'ProjectRestored';
      },
      true,
    );
  }
}
