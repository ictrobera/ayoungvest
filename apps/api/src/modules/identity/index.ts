import type { Router } from 'express';

import type { Container } from '../../container.js';

import { legalRoutes } from './http/legal.routes.js';
import { PrismaLegalDocumentRepository } from './infrastructure/prisma-legal-document.repository.js';

// Identity module (PP1.1): accounts, sessions, sign-up and sign-in, legal documents. Registered
// first, so its session middleware (S03) runs before every other module's routes.
export function register(container: Container, router: Router): void {
  router.use(legalRoutes(new PrismaLegalDocumentRepository(container.prisma)));
}
