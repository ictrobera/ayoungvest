import type { CreateProjectInput, ProjectStatus, ReportReason } from '@ayoungvest/shared';

import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';
import type { CachedBlockQuery } from '../../network/index.js';
import { view, type ProjectView } from '../domain/project.policy.js';

import type { ProjectNotices, ProjectRecord, ProjectRepository } from './ports.js';

// Creating and reading projects (PP1.6-S03, PRJ-01, PRJ-06, D-b, D-299 A-5). Every read loads the
// project by id and runs the policy, then answers: the full project, a summary for visitors of
// public-summary projects, 403 with no fields for a member without access, or one constant 404.

/**
 * `removed`: the team's placeholder of a project moderators removed (D-465, D-466). `notice`: on a
 * hidden or removed project, for the team, the reason and action of the latest hide or remove.
 */
export type ProjectRead = {
  view: Exclude<ProjectView, 'private' | 'none'> | 'removed';
  project: ProjectRecord;
  notice?: { reasonCode: ReportReason | null; actionId: string } | null;
};

export class ProjectService {
  constructor(
    private readonly deps: {
      projects: ProjectRepository;
      blocks: CachedBlockQuery;
      tx: TransactionRunner;
      clock: Clock;
      newId: () => string;
      /** An invitation opens an "Invited people" project to the invitee until it expires (PP1.7). */
      invitationExpiryDays: number;
      notices?: ProjectNotices;
    },
  ) {}

  /** A new private draft, with the owner on its team (PRJ-01, D-c). */
  async create(ownerId: string, input: CreateProjectInput): Promise<ProjectRecord> {
    const { projects, tx, clock, newId } = this.deps;
    const id = newId();
    await tx.run((t) =>
      projects.create(t, { id, ownerId, ...input, at: clock.now(), revisionId: newId() }),
    );
    return (await projects.find(id))!;
  }

  /** The view this viewer gets of each project (for reads, follows, later feed and search). */
  async views(
    viewer: Actor,
    projects: readonly ProjectRecord[],
  ): Promise<Map<string, ProjectView>> {
    const { blocks, clock, invitationExpiryDays } = this.deps;
    const me = viewer.userId && viewer.status === 'active' ? viewer.userId : null;
    const ids = projects.map((p) => p.id);
    const memberships = me ? await this.deps.projects.memberships(me, ids) : new Map();
    // Only "Invited people" projects need the invitation lookup, and only for non-members.
    const invitedTo =
      me && projects.some((p) => p.visibility === 'invited' && !memberships.has(p.id))
        ? await this.deps.projects.openInvitations(
            me,
            ids,
            new Date(clock.now().getTime() - invitationExpiryDays * 86_400_000),
          )
        : new Set<string>();
    const blocked = me ? await blocks.blockedIdsFor(me) : new Set<string>();
    return new Map(
      projects.map((p) => [
        p.id,
        view(
          {
            status: p.status,
            visibility: p.visibility,
            deleted: p.deletedAt !== null,
            moderation: p.moderationStatus,
          },
          {
            signedIn: !!me,
            membership: memberships.get(p.id) ?? null,
            hasInvite: invitedTo.has(p.id),
            blocked: p.ownerId !== me && blocked.has(p.ownerId),
          },
        ),
      ]),
    );
  }

  async get(viewer: Actor, id: string): Promise<ProjectRead> {
    // Always load and evaluate, so every hidden case takes the same path (A-5).
    const project = await this.deps.projects.find(id, true);
    if (project?.moderationStatus === 'removed' && !project.deletedAt && viewer.userId) {
      const onTeam = (await this.deps.projects.memberships(viewer.userId, [id])).has(id);
      if (onTeam) return { view: 'removed', project, notice: await this.notice(id) };
    }
    const seen = project ? (await this.views(viewer, [project])).get(project.id)! : 'none';
    if (seen === 'private') throw new ForbiddenError('PROJECT_PRIVATE');
    if (seen === 'none' || !project) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (project.moderationStatus === 'visible') return { view: seen, project };
    return { view: seen, project, notice: await this.notice(id) }; // the team, on a hidden project
  }

  private async notice(id: string) {
    return (await this.deps.notices?.latest('project', [id]))?.get(id) ?? null;
  }

  listMine(userId: string, status?: ProjectStatus) {
    return this.deps.projects.listMine(userId, status);
  }
}
