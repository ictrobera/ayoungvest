import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import {
  canOpen,
  hiddenReason,
  registerAccountContent,
  registerModerationTarget,
} from '../moderation/index.js';

import { profileGuard } from './index.js';

// Profiles as moderation targets (PP1.11-S02a; TRS-01; D-455, D-457). The snapshot is the display
// name, headline, bio and photo (impersonation reports); its moderation status since S02c.
// Outside the profiles index to avoid a cycle.

export function registerProfileModerationTargets(container: Container): void {
  const { prisma, events } = container;
  const find = (userId: string) => prisma.profile.findFirst({ where: { userId, deletedAt: null } });
  const guard = profileGuard(container);

  registerModerationTarget('profile', {
    async facts(id) {
      const row = await find(id);
      return row && { ownerId: row.userId, status: row.moderationStatus };
    },
    canReport: (viewer, id) => canOpen(() => guard(viewer, id)),
    link: async (id) => `/u/${id}`,
    async snapshot(id) {
      const row = await find(id);
      if (!row) return null;
      return {
        title: row.displayName,
        text: [row.headline, row.bio].filter(Boolean).join('\n\n'),
        links: [],
        images: row.avatarKey ? [{ bucket: 'public' as const, key: row.avatarKey }] : [],
      };
    },
    // S02c: the profile's own status; search and previews refresh on the usual event.
    async setStatus(tx, id, change) {
      await asPrismaTx(tx).profile.update({
        where: { userId: id },
        data: {
          moderationStatus: change.status,
          hiddenBy: change.status === 'visible' ? null : change.hiddenBy,
        },
      });
      await events.publish(tx, { type: 'ProfileUpdated', payload: { userId: id } });
    },
  });

  // A suspension or ban hides the profile from others (S05a, D-485); search and previews follow.
  registerAccountContent('profile', {
    async hide(tx, userId, kind) {
      const { count } = await asPrismaTx(tx).profile.updateMany({
        where: { userId, moderationStatus: 'visible' },
        data: { moderationStatus: 'hidden' as const, hiddenBy: hiddenReason(kind) },
      });
      if (count) await events.publish(tx, { type: 'ProfileUpdated', payload: { userId } });
    },
    async restore(tx, userId, reason) {
      const { count } = await asPrismaTx(tx).profile.updateMany({
        where: { userId, hiddenBy: reason },
        data: { moderationStatus: 'visible' as const, hiddenBy: null },
      });
      if (count) await events.publish(tx, { type: 'ProfileUpdated', payload: { userId } });
    },
  });
}
