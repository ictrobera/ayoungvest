import { loadConfig } from '../../src/config/env.js';
import { seedLegalDocuments } from '../../src/modules/identity/infrastructure/legal-documents.seed.js';
import { createIdGenerator } from '../../src/shared/domain/ids.js';
import { createLogger } from '../../src/shared/infrastructure/logger.js';
import { createPrismaClient } from '../../src/shared/infrastructure/prisma.js';

// `npm run db:seed -w @ayoungvest/api` (PP1.1-S01): reference data every environment needs.
// Idempotent, so deploys can run it after migrations.
const config = loadConfig();
const prisma = createPrismaClient(config, createLogger(config, { service: 'worker' }));
try {
  await seedLegalDocuments(prisma, new Date(), createIdGenerator());
  console.log('seed: legal documents ok');
} finally {
  await prisma.$disconnect();
}
