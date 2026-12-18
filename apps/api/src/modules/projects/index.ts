import { createHmac } from 'node:crypto';

import type { ProjectMetaDto } from '@ayoungvest/shared';
import type { Router } from 'express';

import type { Container } from '../../container.js';
import { NotFoundError } from '../../shared/domain/errors.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';
import { currentLegalVersion } from '../identity/index.js';
import { moderationNotices } from '../moderation/index.js';
import { blockQuery, followQuery, registerFollowTarget } from '../network/index.js';
import { profileGuard } from '../profiles/index.js';

import { JoinMaintenanceService } from './application/join-maintenance.service.js';
import { JoinRequestService } from './application/join-request.service.js';
import { OwnershipService } from './application/ownership.service.js';
import { ProjectLifecycleService } from './application/project-lifecycle.service.js';
import { ProjectMediaService } from './application/project-media.service.js';
import { ProjectMembershipQuery } from './application/project-membership.query.js';
import { ProjectMetaService } from './application/project-meta.service.js';
import { ProjectPublishingService } from './application/project-publishing.service.js';
import { ProjectSectionsService } from './application/project-sections.service.js';
import { ProjectVisibilityQuery } from './application/project-visibility.query.js';
import { ProjectService } from './application/project.service.js';
import { TeamBlocksService } from './application/team-blocks.service.js';
import { TeamSettingsService } from './application/team-settings.service.js';
import { TeamService } from './application/team.service.js';
import { can } from './domain/project.policy.js';
import type { TeamItemRules } from './domain/team-items.js';
import { joinRequestRoutes } from './http/join-requests.routes.js';
import { ownershipRoutes } from './http/ownership.routes.js';
import { projectMediaRoutes } from './http/project-media.routes.js';
import { projectMetaRoutes } from './http/project-meta.routes.js';
import { projectRoutes } from './http/projects.routes.js';
import { teamSettingsRoutes } from './http/team-settings.routes.js';
import { teamRoutes } from './http/team.routes.js';
import { documentInspector } from './infrastructure/document-validator.js';
import { englishLabels } from './infrastructure/english-labels.js';
import { PrismaEmailInviteLog } from './infrastructure/prisma-email-invite-log.js';
import { PrismaOwnershipRepository } from './infrastructure/prisma-ownership.repository.js';
import { PrismaProjectSitemap } from './infrastructure/prisma-project-sitemap.js';
import { PrismaProjectRepository } from './infrastructure/prisma-project.repository.js';
import { PrismaTeamMembersRepository } from './infrastructure/prisma-team-members.repository.js';
import { PrismaTeamRepository } from './infrastructure/prisma-team.repository.js';
import { sharpMediaProcessor } from './infrastructure/sharp-media.processor.js';

// Projects module (PP1.6): the model and rules (S02), creating and reading projects (S03) and
// section saves (S04), publishing (S05), the lifecycle (S06), files (S07) and link previews (S08);
// teams (PP1.7). Other modules use only what is exported here.
export { can, view, visitorSees, type ProjectView } from './domain/project.policy.js';
export { forbiddenKeys } from './domain/dto-allow-list.js';
export type { ProjectVisibilityQuery } from './application/project-visibility.query.js';
export type { JoinMaintenanceService } from './application/join-maintenance.service.js';
export type { OwnershipService } from './application/ownership.service.js';
export type {
  ProfileProject,
  ProjectMembershipQuery,
} from './application/project-membership.query.js';
export { teammateDisplay, type TeammateDisplay } from './domain/team.policy.js';
export {
  noModerationHolds,
  type ModerationHoldQuery,
  type ProjectRepository,
} from './application/ports.js';

/** The project image processor (WebP within 1600 px, no metadata), reused for post images (PP1.8). */
export const imageProcessor = sharpMediaProcessor;

export function projectRepository(container: Container): PrismaProjectRepository {
  return new PrismaProjectRepository(container.prisma, newId);
}

export function projectService(container: Container): ProjectService {
  return new ProjectService({
    projects: new PrismaProjectRepository(container.prisma, newId),
    blocks: blockQuery(container),
    tx: container.tx,
    clock: container.clock,
    newId,
    invitationExpiryDays: container.config.INVITATION_EXPIRY_DAYS,
    notices: moderationNotices(container),
  });
}

/** Which projects a viewer may see (follows now; feed, search and AI later). */
export function projectVisibilityQuery(container: Container): ProjectVisibilityQuery {
  return new ProjectVisibilityQuery({
    projects: new PrismaProjectRepository(container.prisma, newId),
    service: projectService(container),
  });
}

/** Who is on which team (P1.8 updates, P3.2 Lab, P3.12 AI context; profiles in S04). */
export function projectMembershipQuery(container: Container): ProjectMembershipQuery {
  return new ProjectMembershipQuery({
    projects: new PrismaProjectRepository(container.prisma, newId),
    service: projectService(container),
  });
}

/** A project's link-preview data (PP1.6-S08), for the site's own preview pages (PP1.14-Y5). */
export function projectMeta(container: Container): (id: string) => Promise<ProjectMetaDto> {
  const meta = metaService(container);
  return (id) => meta.get(id);
}

function metaService(container: Container): ProjectMetaService {
  const api = new URL(container.config.API_ORIGIN).origin;
  return new ProjectMetaService({
    projects: new PrismaProjectRepository(container.prisma, newId),
    reads: projectService(container),
    cache: container.cache,
    storage: container.storage,
    labels: englishLabels,
    imageUrl: (id) => `${api}/api/v1/projects/${id}/og-image`,
    defaultImageUrl: `${container.config.APP_ORIGIN}/og-default.png`,
  });
}

/** Previews are cleared whenever what they show, or who may see it, changes (PP1.6-S08). */
export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const meta = metaService(container);
  const clear = (event: { payload: { projectId: string } }) =>
    meta.invalidate(event.payload.projectId);
  registry.on('ProjectUpdated', clear);
  registry.on('ProjectPublished', clear);
  registry.on('ProjectVisibilityChanged', clear);
  registry.on('ProjectUnpublished', clear);
  registry.on('ProjectArchived', clear);
  registry.on('ProjectUnarchived', clear);
  registry.on('ProjectDeleted', clear);
  registry.on('ProjectRestored', clear);
  // Archived or deleted: pending join requests close with the neutral notice (PP1.7-S04, D-b).
  const joins = joinRequestService(container);
  const close = (event: { payload: { projectId: string } }) =>
    joins.closeAll(event.payload.projectId);
  registry.on('ProjectArchived', close);
  registry.on('ProjectDeleted', close);
  // A teammate who leaves or is removed loses any ownership offer, silently (PP1.7-S06, D-c).
  const ownership = ownershipService(container);
  registry.on('ProjectMemberRemoved', (event) =>
    ownership.cancelSilently(event.payload.projectId, event.payload.userId),
  );
  // A ban (PP1.11-S05b, D-487): shared projects the person owned pass to the longest-serving
  // admin, or are archived without one (P1.7); then each of their teams is told.
  registry.on('ModerationActionTaken', async ({ payload }) => {
    if (payload.action !== 'ban_user') return;
    const userId = payload.subjectUserId;
    const owned = await container.prisma.project.findMany({
      where: { ownerId: userId, deletedAt: null, members: { some: { userId: { not: userId } } } },
      select: { id: true },
    });
    for (const { id } of owned) {
      await ownership.systemTransferOnAccountDeletion(id, userId, 'account_ban');
    }
    const teams = await container.prisma.projectMember.findMany({
      where: { userId, project: { deletedAt: null } },
      select: { projectId: true, project: { select: { ownerId: true } } },
    });
    const ownedIds = new Set(owned.map((p) => p.id));
    await container.tx.run(async (tx) => {
      for (const team of teams) {
        const moved = ownedIds.has(team.projectId) && team.project.ownerId !== userId;
        await container.events.publish(tx, {
          type: 'ProjectMemberBanned',
          payload: {
            projectId: team.projectId,
            userId,
            newOwnerId: moved ? team.project.ownerId : null,
          },
        });
      }
    });
  });
  // Blocks inside teams: silent closures, membership untouched (PP1.7-S07, TRS-02, D-d).
  const blocks = new TeamBlocksService({
    requests: new PrismaTeamRepository(container.prisma),
    invitations: new PrismaTeamMembersRepository(container.prisma),
    offers: new PrismaOwnershipRepository(container.prisma),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
  });
  registry.on('UserBlocked', (event) =>
    blocks.onBlocked(event.payload.blockerId, event.payload.blockedId),
  );
}

/** Join requests (PP1.7-S02–S04): routes, the closures on archive and delete, the daily job. */
export function joinRequestService(container: Container): JoinRequestService {
  return new JoinRequestService({
    team: new PrismaTeamRepository(container.prisma),
    projects: new PrismaProjectRepository(container.prisma, newId),
    reads: projectService(container),
    blocks: blockQuery(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    rules: teamRules(container),
    defaultCap: container.config.TEAM_CAP,
  });
}

export function teamService(container: Container): TeamService {
  return new TeamService({
    members: new PrismaTeamMembersRepository(container.prisma),
    requests: new PrismaTeamRepository(container.prisma),
    projects: new PrismaProjectRepository(container.prisma, newId),
    reads: projectService(container),
    blocks: blockQuery(container),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    rules: teamRules(container),
    defaultCap: container.config.TEAM_CAP,
    inviteLog: emailInviteLog(container),
  });
}

/** Email-invite attempts (PP1.9-S05, A-4), for the invite and the daily purge. */
export function emailInviteLog(container: Container): PrismaEmailInviteLog {
  return new PrismaEmailInviteLog(container.prisma, {
    // An HMAC with the rate-limit secret and its own label: no raw email, no new secret.
    hash: (email) =>
      createHmac('sha256', container.config.RATE_LIMIT_PEPPER)
        .update(`email-invite:${email}`)
        .digest('hex')
        .slice(0, 32),
    newId,
    clock: container.clock,
  });
}

/** Ownership offers and the account-deletion handover (PP1.7-S06; P1.12 calls the system path). */
export function ownershipService(container: Container): OwnershipService {
  return new OwnershipService({
    offers: new PrismaOwnershipRepository(container.prisma),
    members: new PrismaTeamMembersRepository(container.prisma),
    projects: new PrismaProjectRepository(container.prisma, newId),
    blocks: blockQuery(container),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    rules: teamRules(container),
  });
}

export function joinMaintenanceService(container: Container): JoinMaintenanceService {
  return new JoinMaintenanceService({
    team: new PrismaTeamRepository(container.prisma),
    invitations: new PrismaTeamMembersRepository(container.prisma),
    blocks: blockQuery(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    rules: teamRules(container),
  });
}

/** The team time rules from config (PP1.7). */
export function teamRules(container: Container): TeamItemRules {
  const c = container.config;
  return {
    joinExpiryDays: c.JOIN_REQUEST_EXPIRY_DAYS,
    invitationExpiryDays: c.INVITATION_EXPIRY_DAYS,
    offerExpiryDays: c.OWNERSHIP_OFFER_EXPIRY_DAYS,
    declineCooldownDays: c.JOIN_DECLINE_COOLDOWN_DAYS,
    reminderDays: c.JOIN_EXPIRY_REMINDER_DAYS,
    historyDays: c.TEAM_HISTORY_RETENTION_DAYS,
  };
}

/** The projects sitemap's rows (PP1.14-S04): published public-summary projects. */
export function projectSitemap(container: Pick<Container, 'prisma'>) {
  const query = new PrismaProjectSitemap(container.prisma);
  return (limit: number) => query.indexable(limit);
}

export function register(container: Container, router: Router): void {
  router.use(projectMetaRoutes(metaService(container)));
  const repository = new PrismaProjectRepository(container.prisma, newId);
  const follows = followQuery(container);
  router.use(
    projectRoutes({
      projects: projectService(container),
      sections: new ProjectSectionsService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
      }),
      // The owner (and project admins in P1.7) see the followers; others: not found.
      followers: async (viewer, id, page) => {
        const project = viewer.userId ? await repository.find(id) : null;
        const permission =
          project && !project.deletedAt
            ? (await repository.memberships(viewer.userId!, [id])).get(id)
            : undefined;
        if (!project || !can.archive(permission ?? null)) {
          throw new NotFoundError('PROJECT_NOT_FOUND');
        }
        return {
          rows: await follows.followers('project', id, project.ownerId, page),
          total: await follows.count('project', id, project.ownerId),
        };
      },
      publicUrl: (key) => container.storage.publicUrl(key),
      publishing: new ProjectPublishingService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
        ipNoticeVersion: () => currentLegalVersion(container, 'ip_notice'),
      }),
      restoreDays: container.config.PROJECT_RESTORE_DAYS,
      isFollowing: (userId, projectId) => follows.isFollowing(userId, 'project', projectId),
      teamAccess: async (userId, projectId) => {
        const permission =
          (await repository.memberships(userId, [projectId])).get(projectId) ?? null;
        return { permission, editor: can.edit(permission) };
      },
      lifecycle: new ProjectLifecycleService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        restoreDays: container.config.PROJECT_RESTORE_DAYS,
      }),
    }),
  );
  router.use(
    projectMediaRoutes({
      media: new ProjectMediaService({
        projects: repository,
        reads: projectService(container),
        images: sharpMediaProcessor,
        documents: documentInspector,
        storage: container.storage,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
      }),
      uploadLimit: container.rateLimit('upload'),
    }),
  );
  router.use(
    joinRequestRoutes({
      joins: joinRequestService(container),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
  router.use(
    teamRoutes({
      team: teamService(container),
      publicUrl: (key) => container.storage.publicUrl(key),
      emailInviteLimit: container.rateLimit('emailInvite'),
    }),
  );
  router.use(
    ownershipRoutes({
      ownership: ownershipService(container),
      clock: container.clock,
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
  router.use(
    teamSettingsRoutes({
      settings: new TeamSettingsService({
        membership: projectMembershipQuery(container),
        members: new PrismaTeamMembersRepository(container.prisma),
        projects: repository,
        profileGuard: profileGuard(container),
        audit: auditService(container),
        tx: container.tx,
        requests: new PrismaTeamRepository(container.prisma),
        clock: container.clock,
        defaultCap: container.config.TEAM_CAP,
        invitationExpiryDays: container.config.INVITATION_EXPIRY_DAYS,
      }),
    }),
  );
  // Projects can be followed when the member may see them (NET-04, plan T8).
  const visibility = projectVisibilityQuery(container);
  registerFollowTarget('project', (viewer, id) => visibility.canView(viewer, id));
}
