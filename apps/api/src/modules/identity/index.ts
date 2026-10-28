import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { csrf } from '../../shared/http/middleware/csrf.js';

import { SessionService } from './application/session.service.js';
import { authRoutes } from './http/auth.routes.js';
import { legalRoutes } from './http/legal.routes.js';
import { sessionMiddleware } from './http/session.middleware.js';
import { PrismaLegalDocumentRepository } from './infrastructure/prisma-legal-document.repository.js';
import { PrismaSessionRepository } from './infrastructure/prisma-session.repository.js';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository.js';

// Identity module (PP1.1): accounts, sessions, sign-up and sign-in, legal documents. Registered
// first, so the session middleware and the CSRF check (S03) run before every other module's routes.
export function register(container: Container, router: Router): void {
  const { config, prisma } = container;
  const cookieName = config.SESSION_COOKIE_NAME;
  const sessions = new SessionService({
    sessions: new PrismaSessionRepository(prisma),
    users: new PrismaUserRepository(prisma),
    clock: container.clock,
    newId,
    ipHashSalt: config.IP_HASH_SALT,
  });
  router.use(sessionMiddleware(sessions, cookieName));
  router.use(csrf({ allowedOrigins: [config.APP_ORIGIN, config.API_ORIGIN] }));
  router.use(authRoutes(sessions, cookieName));
  router.use(legalRoutes(new PrismaLegalDocumentRepository(prisma)));
}
