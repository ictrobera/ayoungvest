import type { Container } from '../../container.js';
import { canOpen, registerModerationTarget } from '../moderation/index.js';

import { profileGuard } from './index.js';

// Profiles as moderation targets (PP1.11-S02a; TRS-01; D-455, D-457). The snapshot is the display
// name, headline, bio and photo (impersonation reports). The moderation status arrives in S02b.
// Outside the profiles index to avoid a cycle.

export function registerProfileModerationTargets(container: Container): void {
  const { prisma } = container;
  const find = (userId: string) => prisma.profile.findFirst({ where: { userId, deletedAt: null } });
  const guard = profileGuard(container);

  registerModerationTarget('profile', {
    async facts(id) {
      const row = await find(id);
      return row && { ownerId: row.userId, status: null };
    },
    canReport: (viewer, id) => canOpen(() => guard(viewer, id)),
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
  });
}
