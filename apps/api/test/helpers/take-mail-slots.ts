import { loadConfig } from '../../src/config/env.js';
import { MailSendLimit } from '../../src/shared/infrastructure/email/send-limit.js';
import { createLogger } from '../../src/shared/infrastructure/logger.js';
import { createPrismaClient } from '../../src/shared/infrastructure/prisma.js';

// A separate process taking email slots (PP1.14-Y4, email.limit.test.ts): `tsx take-mail-slots.ts
// <limit> <tries> <start ms>` waits until the start time, tries `tries` times, prints how many
// it took. Test code only.
const [limit, tries, startAt] = process.argv.slice(2).map(Number) as [number, number, number];
const config = loadConfig();
const prisma = createPrismaClient(config, createLogger(config, { service: 'test' }));
const slots = new MailSendLimit(prisma, limit);
await prisma.counter.count(); // connected before the start
while (Date.now() < startAt) await new Promise((resolve) => setTimeout(resolve, 5));
let taken = 0;
for (let i = 0; i < tries; i += 1) if (await slots.take(true)) taken += 1;
process.stdout.write(String(taken));
await prisma.$disconnect();
