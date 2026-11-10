import type { ProjectVisibility } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { can } from '../domain/project.policy.js';
import { checkPublish, ipNoticeRule, needsAck } from '../domain/publish-rules.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';

// Publishing (PP1.6-S05, PRJ-01, PRJ-06, PRJ-07, D-c, D-d, D-295, D-302 A-4). A draft becomes
// published only with its required fields and a chosen level. Members and Public summary need
// the IP notice accepted for the current notice version; the acceptance is recorded with that
// version and asked again only when the level changes after a new version. Unpublishing makes it
// a private draft again but keeps the level as the default for next time.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectPublished: { projectId: string; visibility: ProjectVisibility };
    ProjectVisibilityChanged: { projectId: string; from: ProjectVisibility; to: ProjectVisibility };
    ProjectUnpublished: { projectId: string };
  }
}

type Change = { visibility: ProjectVisibility; ipNoticeAcknowledged?: boolean | undefined };

export class ProjectPublishingService {
  constructor(
    private readonly deps: {
      projects: ProjectRepository;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      /** The current IP notice version (legal_documents); null if none is published. */
      ipNoticeVersion: () => Promise<string | null>;
    },
  ) {}

  /** The project, locked, if this member may publish it (others: as if it didn't exist). */
  private async managed(t: Tx, actor: Actor, id: string): Promise<ProjectRecord> {
    const { projects } = this.deps;
    const project = await projects.lockAndRead(t, id);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    const permission = (await projects.memberships(actor.userId!, [id])).get(id) ?? null;
    if (!permission) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (!can.publish(permission)) throw new ForbiddenError();
    if (project.status === 'archived') throw new ConflictError('PROJECT_ARCHIVED');
    return project;
  }

  /** PRJ-07: record an acceptance when the level needs one and none counts yet. */
  private async ipNotice(t: Tx, actor: Actor, project: ProjectRecord, change: Change) {
    const { projects, clock, newId } = this.deps;
    if (ipNoticeRule(change.visibility) !== 'ack_required') return;
    const version = (await this.deps.ipNoticeVersion()) ?? '0';
    if (!needsAck(change.visibility, await projects.ipAcks(t, project.id), version)) return;
    if (!change.ipNoticeAcknowledged) {
      throw new ValidationError({ ipNoticeAcknowledged: ['REQUIRED'] }, 'IP_NOTICE_REQUIRED', {
        noticeVersion: version,
      });
    }
    await projects.addIpAck(t, {
      id: newId(),
      projectId: project.id,
      userId: actor.userId!,
      visibility: change.visibility,
      noticeVersion: version,
      at: clock.now(),
    });
  }

  private revision(
    t: Tx,
    actor: Actor,
    id: string,
    step: 'publish' | 'visibility' | 'unpublish',
    changed: Record<string, { before: unknown; after: unknown }>,
  ) {
    return this.deps.projects.appendRevision(t, {
      id: this.deps.newId(),
      projectId: id,
      editorId: actor.userId!,
      section: step,
      changedFields: changed,
      at: this.deps.clock.now(),
    });
  }

  async publish(actor: Actor, id: string, change: Change): Promise<void> {
    const { projects, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const project = await this.managed(t, actor, id);
      if (project.status === 'published') throw new ConflictError('ALREADY_PUBLISHED');
      const check = checkPublish(project, change.visibility);
      if (!check.ok) {
        throw check.code === 'PROJECT_INCOMPLETE'
          ? new ValidationError({ project: check.missing }, 'PROJECT_INCOMPLETE', {
              missing: check.missing,
            })
          : new ValidationError({ visibility: ['REQUIRED'] }, 'VISIBILITY_REQUIRED');
      }
      await this.ipNotice(t, actor, project, change);
      const now = clock.now();
      await projects.setPublishState(
        t,
        id,
        {
          status: 'published',
          visibility: change.visibility,
          visibilitySetAt: now,
          ...(project.publishedAt ? {} : { publishedAt: now }),
        },
        now,
      );
      await this.revision(t, actor, id, 'publish', {
        status: { before: project.status, after: 'published' },
        visibility: { before: project.visibility, after: change.visibility },
      });
      await events.publish(t, {
        type: 'ProjectPublished',
        payload: { projectId: id, visibility: change.visibility },
      });
    });
  }

  /** Lowering takes effect at once (D-c); the preview cache listens to the event (S08). */
  async changeVisibility(actor: Actor, id: string, change: Change): Promise<void> {
    const { projects, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const project = await this.managed(t, actor, id);
      if (project.status !== 'published') throw new ConflictError('PROJECT_NOT_PUBLISHED');
      if (project.visibility === change.visibility) return;
      await this.ipNotice(t, actor, project, change);
      const now = clock.now();
      await projects.setPublishState(
        t,
        id,
        { status: 'published', visibility: change.visibility, visibilitySetAt: now },
        now,
      );
      await this.revision(t, actor, id, 'visibility', {
        visibility: { before: project.visibility, after: change.visibility },
      });
      await events.publish(t, {
        type: 'ProjectVisibilityChanged',
        payload: { projectId: id, from: project.visibility, to: change.visibility },
      });
    });
  }

  /** Back to a private draft; the level stays as the default for the next publish (A-4). */
  async unpublish(actor: Actor, id: string): Promise<void> {
    const { projects, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const project = await this.managed(t, actor, id);
      if (project.status !== 'published') throw new ConflictError('PROJECT_NOT_PUBLISHED');
      await projects.setPublishState(t, id, { status: 'draft' }, clock.now());
      await this.revision(t, actor, id, 'unpublish', {
        status: { before: 'published', after: 'draft' },
      });
      await events.publish(t, { type: 'ProjectUnpublished', payload: { projectId: id } });
    });
  }
}
