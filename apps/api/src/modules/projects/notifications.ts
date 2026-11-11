import type { Container } from '../../container.js';
import type { Actor } from '../../shared/domain/actor.js';
import {
  registerNotificationHandler,
  registerTargetResolver,
  type NotificationCommand,
} from '../notifications/index.js';

import type { ProjectTeamEvent } from './application/project-lifecycle.service.js';

import { projectVisibilityQuery } from './index.js';

// Project notifications (PP1.6-S06, D-302 A-7): archive, delete and restore tell everyone on the
// team except whoever did it (the owner only until P1.7 adds members). A project notification
// links to the project while the reader may see it.

let mappersRegistered = false;

const toTeam =
  (type: 'project.archived' | 'project.deleted' | 'project.restored') =>
  ({ payload: p }: { payload: ProjectTeamEvent }): NotificationCommand[] =>
    p.teamIds
      .filter((userId) => userId !== p.actorId)
      .map((recipientId) => ({
        kind: 'notify',
        type,
        recipientId,
        actorId: p.actorId,
        target: { type: 'project', id: p.projectId },
      }));

export function registerProjectNotifications(container: Container): void {
  const visibility = projectVisibilityQuery(container);
  registerTargetResolver('project', async (ids, viewerId) => {
    // The reader of a notification is a signed-in member.
    const reader: Actor = { userId: viewerId, roles: [], emailVerified: true, status: 'active' };
    const visible = await visibility.visibleProjectIds(reader, ids);
    return new Map(ids.map((id) => [id, visible.has(id) ? { href: `/projects/${id}` } : null]));
  });
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler('ProjectArchived', toTeam('project.archived'));
  registerNotificationHandler('ProjectDeleted', toTeam('project.deleted'));
  registerNotificationHandler('ProjectRestored', toTeam('project.restored'));
}
