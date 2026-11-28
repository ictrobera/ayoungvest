import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { registerSessionRevoker, signInAppealInfo } from '../moderation/index.js';

import { SessionService } from './application/session.service.js';
import { setSignInRestriction } from './application/sign-in-restriction.js';
import { PrismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository.js';

// Identity's part in account restrictions (PP1.11-S05a; SEC-03; D-484, D-485): a suspension or
// ban ends every session, and the sign-in error shows the reason and an appeal link. Outside the
// identity index to avoid a cycle.

export function registerIdentityModerationHooks(container: Container): void {
  const sessions = new SessionService({
    sessions: new PrismaSessionRepository(container.prisma),
    users: new PrismaUserRepository(container.prisma),
    clock: container.clock,
    newId,
    ipHashSalt: container.config.IP_HASH_SALT,
  });
  registerSessionRevoker((tx, userId) => sessions.revokeAll(userId, { tx }));
  setSignInRestriction(signInAppealInfo(container));
}
