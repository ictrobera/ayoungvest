import type { ModerationQueue, ReportTargetType } from '@ayoungvest/shared';

import { highestRole, isModeratorOrAdmin } from './roles.js';

// Which queue a new case opens in (PP1.11-S01b; OPP-07, D-f). Opportunities go to curators; items
// owned (or notes written) by a moderator or admin go to the admin-only queue; everything else to
// moderators. A case keeps its queue even if the owner's role changes later (A-2).

export function routeCase(
  targetType: ReportTargetType,
  ownerRoles: readonly string[] | null,
): ModerationQueue {
  if (targetType === 'opportunity') return 'curation';
  if (ownerRoles && isModeratorOrAdmin(highestRole(ownerRoles))) return 'admin';
  return 'moderation';
}
