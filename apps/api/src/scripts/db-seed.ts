import { loadConfig } from '../config/env.js';
import { seedLegalDocuments } from '../modules/identity/infrastructure/legal-documents.seed.js';
import { createIdGenerator } from '../shared/domain/ids.js';
import { createLogger } from '../shared/infrastructure/logger.js';
import { createPrismaClient } from '../shared/infrastructure/prisma.js';

// Reference data every environment needs (PP1.1-S01): the legal documents. Idempotent, so each
// release runs it after the migrations: `npm run db:seed` locally (prisma/seed), `node
// dist/scripts/db-seed.js` on Yegara (PP1.14-Y6), where the release has no TypeScript runner.
export async function seed(): Promise<void> {
  const config = loadConfig();
  const prisma = createPrismaClient(config, createLogger(config, { service: 'cli' }));
  try {
    await seedLegalDocuments(prisma, createIdGenerator());
    console.log('seed: legal documents ok');
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('db-seed.js')) await seed();
