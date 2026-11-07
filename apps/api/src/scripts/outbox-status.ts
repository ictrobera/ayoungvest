import { loadConfig } from '../config/env.js';
import { createLogger } from '../shared/infrastructure/logger.js';
import { outboxCounts } from '../shared/infrastructure/outbox.js';
import { createPrismaClient } from '../shared/infrastructure/prisma.js';

// `npm run outbox:status -w @ayoungvest/api` (PM0.2-S08, D-180): prints pending and dead-lettered
// outbox events. Read-only: it only counts rows. Requeue with `npm run outbox:requeue` (PP1.2-S02).
const config = loadConfig();
const prisma = createPrismaClient(config, createLogger(config, { service: 'worker' }));
try {
  console.log(JSON.stringify(await outboxCounts(prisma)));
} finally {
  await prisma.$disconnect();
}
