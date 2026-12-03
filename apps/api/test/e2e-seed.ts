import { loadConfig } from '../src/config/env.js';
import { adminUsersService } from '../src/modules/admin/index.js';
import { Argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2.hasher.js';
import { seedLegalDocuments } from '../src/modules/identity/infrastructure/legal-documents.seed.js';
import { PrismaDisplayNames } from '../src/modules/identity/infrastructure/prisma-display-names.js';
import { opportunityImport } from '../src/modules/opportunities/index.js';
import { searchIndexer } from '../src/modules/search/index.js';
import { systemClock } from '../src/shared/domain/clock.js';
import { createIdGenerator } from '../src/shared/domain/ids.js';
import { createLogger } from '../src/shared/infrastructure/logger.js';
import { PrismaOutboxPublisher } from '../src/shared/infrastructure/outbox.js';
import {
  createPrismaClient,
  PrismaTransactionRunner,
} from '../src/shared/infrastructure/prisma.js';
import { closeRedis, createRedis } from '../src/shared/infrastructure/redis.js';

import { closeOwnerDb, truncateAll } from './helpers/db.js';

// Full-stack browser-test data (PP1.1-S10, D-244). Test code: run only through
// `scripts/with-test-db.mjs`, so it writes to the test database, never the development one.
// It empties the test database first (integration tests share it and leave their last file's rows,
// such as an extra admin, which let the role spec remove the e2e admin's role; PP1.13-S05b,
// D-586), then creates the e2e accounts, publishes the legal documents and clears sign-in counters,
// rate limits and the cached settings, so every browser-test run starts from the same state.
// Usage: E2E_PASSWORD=... node scripts/with-test-db.mjs tsx --env-file-if-exists=.env test/e2e-seed.ts

export const E2E_ACCOUNTS = {
  member: { email: 'e2e-member@example.com', verified: true, roles: ['member'] },
  admin: { email: 'e2e-admin@example.com', verified: true, roles: ['member', 'admin'] },
  unverified: { email: 'e2e-unverified@example.com', verified: false, roles: ['member'] },
  lockout: { email: 'e2e-lockout@example.com', verified: true, roles: ['member'] },
  // Its sessions all end when it resets its password (S12), so no other spec may use it.
  reset: { email: 'e2e-reset@example.com', verified: true, roles: ['member'] },
  // Changes its password in the settings spec (S13), which ends its other sessions.
  settings: { email: 'e2e-settings@example.com', verified: true, roles: ['member'] },
  // Gets roles granted in the role-editor spec (PP1.2-S05); no other spec may use it.
  roles: { email: 'e2e-roles@example.com', verified: true, roles: ['member'] },
  // A moderator: Users read-only, no role editor (PP1.2-S05, D-255 A-9).
  moderator: { email: 'e2e-moderator@example.com', verified: true, roles: ['member', 'moderator'] },
  // Its profile is made public and members-only in the profile-view spec (PP1.3-S11) only.
  profile: { email: 'e2e-profile@example.com', verified: true, roles: ['member'] },
  // Changes its calendar and theme in the preferences spec (PP1.3-S12) only.
  preferences: { email: 'e2e-preferences@example.com', verified: true, roles: ['member'] },
  // Edits its profile and makes it public in the profile-edit spec (PP1.3-S13) only.
  editProfile: { email: 'e2e-edit-profile@example.com', verified: true, roles: ['member'] },
  // Gets three notifications below and reads them in the notifications spec (PP1.4-S03) only.
  notifications: { email: 'e2e-notifications@example.com', verified: true, roles: ['member'] },
  // Connect with each other from their profiles in the network-profile spec (PP1.5-S05) only.
  connectA: { email: 'e2e-connect-a@example.com', verified: true, roles: ['member'] },
  connectB: { email: 'e2e-connect-b@example.com', verified: true, roles: ['member'] },
  // Request and accept through the bell and the Network page in the network spec (PP1.5-S07) only.
  networkA: { email: 'e2e-network-a@example.com', verified: true, roles: ['member'] },
  networkB: { email: 'e2e-network-b@example.com', verified: true, roles: ['member'] },
  // UC-02 in the find-cofounder spec (PP1.9-S08) only: the seeker searches and asks the co-founder,
  // who is open to co-found and has the skill searched for.
  cofoundSeeker: { email: 'e2e-cofound-seeker@example.com', verified: true, roles: ['member'] },
  cofounder: { email: 'e2e-cofounder@example.com', verified: true, roles: ['member'] },
  // These two haven't finished onboarding (PP1.3-S09, S10); the others have, so they land where
  // their specs expect. Each is used by one onboarding test only.
  // Sees opportunity picks in its empty feed and turns on "Include unverified" in the
  // empty-feed spec (PP1.10-S07b) only; its sector is agritech.
  picks: { email: 'e2e-picks@example.com', verified: true, roles: ['member'] },
  onboarding: { email: 'e2e-onboarding@example.com', verified: true, roles: ['member'] },
  onboardingSkip: { email: 'e2e-onboarding-skip@example.com', verified: true, roles: ['member'] },
  // Reads dates in the Ethiopian calendar in the l10n spec (PP1.14-S06), and nothing else.
  l10n: { email: 'e2e-l10n@example.com', verified: true, roles: ['member'] },
} as const;

const password = process.env.E2E_PASSWORD;
if (!password) throw new Error('E2E_PASSWORD must be set');
const config = loadConfig();
if (config.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
  throw new Error('e2e-seed only runs against DATABASE_URL_TEST (use scripts/with-test-db.mjs)');
}

const logger = createLogger(config, { service: 'worker' });
const prisma = createPrismaClient(config, logger);
const redis = createRedis(config, logger, { forWorker: false });
const newId = createIdGenerator();
try {
  await truncateAll(prisma);
  await seedLegalDocuments(prisma, newId);
  const passwordHash = await new Argon2PasswordHasher().hash(password);
  const emails = Object.values(E2E_ACCOUNTS).map((a) => a.email);
  await prisma.user.deleteMany({ where: { emailNormalized: { in: emails } } });
  for (const [name, account] of Object.entries(E2E_ACCOUNTS)) {
    await prisma.user.create({
      data: {
        id: newId(),
        email: account.email,
        emailNormalized: account.email,
        passwordHash,
        emailVerifiedAt: account.verified ? new Date() : null,
        calendar: name === 'l10n' ? 'ethiopian' : 'gregorian',
        // The admin role comes from the admin:create path below, so the audit log has its entry.
        roles: { create: account.roles.filter((r) => r !== 'admin').map((role) => ({ role })) },
        profile: {
          create: {
            displayName: `E2E ${name}`,
            onboardingCompletedAt: name.startsWith('onboarding') ? null : new Date(),
          },
        },
      },
    });
  }
  // No feature creates notifications before P1.5, so the spec's are seeded (PP1.4-S03, D-278 A-7):
  // a grouped like from two people, a comment, and a moderation warning.
  const idOf = async (email: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { emailNormalized: email } })).id;
  const recipient = await idOf(E2E_ACCOUNTS.notifications.email);
  const [hana, dawit] = await Promise.all([
    idOf(E2E_ACCOUNTS.member.email),
    idOf(E2E_ACCOUNTS.profile.email),
  ]);
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
  // Since P1.8 a notification about a post links to it only if the reader can open it, so the
  // comment and the like are about two real posts of the recipient (PP1.8, PR #73).
  const [p1, p2] = [newId(), newId()];
  for (const [id, minutes] of [
    [p1, 40],
    [p2, 35],
  ] as const) {
    await prisma.post.create({
      data: {
        id,
        authorId: recipient,
        body: 'Seeded post',
        category: 'progress',
        createdAt: at(minutes),
      },
    });
  }
  const seeded = [
    { type: 'moderation.warning', urgent: true, actorId: null, minutes: 30 },
    { type: 'comment.created', actorId: dawit, targetId: p2, minutes: 20 },
    { type: 'like.created', actorId: hana, targetId: p1, actors: [hana, dawit], minutes: 10 },
  ];
  for (const n of seeded) {
    await prisma.notification.create({
      data: {
        id: newId(),
        userId: recipient,
        type: n.type,
        urgent: n.urgent ?? false,
        actorId: n.actorId,
        ...(n.targetId ? { targetType: 'post', targetId: n.targetId } : {}),
        actorCount: n.actors?.length ?? 1,
        createdAt: at(n.minutes),
        lastActivityAt: at(n.minutes),
        ...(n.actors
          ? {
              groupKey: `like.created:post:${n.targetId}`,
              actors: {
                create: n.actors.map((actorId, i) => ({ actorId, createdAt: at(n.minutes + i) })),
              },
            }
          : {}),
      },
    });
  }
  // The co-founder for UC-02 (PP1.9-S08): looking for a co-founder, with one skill. Then every
  // seeded profile goes into the search index, as the reindex command does (PP1.9-S01).
  const cofounder = await idOf(E2E_ACCOUNTS.cofounder.email);
  await prisma.profile.update({
    where: { userId: cofounder },
    data: {
      headline: 'Building irrigation tools',
      tags: { create: [{ kind: 'looking_for', code: 'co_founder' }] },
      skills: {
        create: {
          position: 0,
          skill: {
            connectOrCreate: {
              where: { nameNormalized: 'soil science' },
              create: { id: newId(), name: 'Soil science', nameNormalized: 'soil science' },
            },
          },
        },
      },
    },
  });
  await searchIndexer({ prisma, clock: systemClock }).reindex('profile', {});
  // One visitor who reached the search limit (PP1.9-S11), for the admin's Search abuse page. The
  // row is written directly so no test has to exhaust a shared limit. Upserted: the seed reruns.
  const hour = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
  await prisma.searchAbuseEvent.upsert({
    where: { subjectKey_windowStart: { subjectKey: 'ip:e2eabuse0000', windowStart: hour } },
    update: { hits: 2, lastHitAt: new Date() },
    create: {
      id: newId(),
      subjectKey: 'ip:e2eabuse0000',
      ipHash: 'e2eabuse0000',
      tier: 'searchVisitor',
      hits: 2,
      windowStart: hour,
      lastHitAt: new Date(),
    },
  });
  // Promotes the admin like `npm run admin:create` (PP1.2-S02): audited as system (PP1.2-S03 E2E).
  await adminUsersService({
    prisma,
    tx: new PrismaTransactionRunner(prisma),
    displayNames: new PrismaDisplayNames(prisma),
    clock: systemClock,
  }).bootstrapAdmin(E2E_ACCOUNTS.admin.email);
  await prisma.profileTag.create({
    data: { profileId: await idOf(E2E_ACCOUNTS.picks.email), kind: 'sector', code: 'agritech' },
  });
  // Three Hub listings (PP1.10-S07a, S07b), published by the admin through the curation services: one
  // verified, two not. They reach the search index through the outbox, as projects do. The seed
  // reruns, so earlier listings and sources are removed first (test database only).
  await prisma.opportunity.deleteMany({});
  await prisma.opportunitySource.deleteMany({});
  const hub = opportunityImport({
    prisma,
    tx: new PrismaTransactionRunner(prisma),
    displayNames: new PrismaDisplayNames(prisma),
    clock: systemClock,
    events: new PrismaOutboxPublisher(systemClock),
    config: { REQUIRE_SECOND_CURATOR: false },
  });
  const curatorId = await idOf(E2E_ACCOUNTS.admin.email);
  const curator = {
    userId: curatorId,
    roles: ['member', 'admin'],
    emailVerified: true,
    status: 'active',
  } as const;
  await hub.sources.create(curator, {
    name: 'E2E Foundation',
    domains: ['example.org'],
    permittedUse: 'link_and_summary',
    termsUrl: 'https://example.org/terms',
    termsNote: 'Linking and short summaries allowed.',
    termsCheckedAt: '2026-11-25',
  });
  const sourceId = (await hub.sourceIdByName('E2E Foundation'))!;
  const nextYear = new Date().getUTCFullYear() + 1;
  for (const [title, extra, verify] of [
    ['E2E Seed Grant', { sectors: ['agritech'], stages: ['idea'] }, true],
    [
      'E2E Water Fellowship',
      { sectors: ['water_sanitation'], stages: ['mvp'], type: 'fellowship' },
      false,
    ],
    ['E2E Farm Training', { sectors: ['agritech'], stages: ['idea'], type: 'training' }, false],
  ] as const) {
    const id = await hub.curation.save(curator, null, {
      fields: {
        title,
        organizationName: 'E2E Foundation',
        type: 'grant',
        sourceId,
        sourceUrl: `https://example.org/calls/${title.toLowerCase().replaceAll(' ', '-')}`,
        applicationUrl: null,
        eligibleGeography: ['east_africa'],
        rolling: false,
        deadline: `${nextYear}-01-31`,
        deadlineTimezone: 'Africa/Nairobi',
        publicationDate: null,
        description: 'Seed funding for early teams.',
        eligibility: null,
        benefits: 'USD 10,000',
        requirements: null,
        unconfirmedFields: [],
        ...extra,
      },
    });
    await hub.lifecycle.publish(curator, id);
    if (verify) {
      await hub.verification.verify(curator, id, {
        method: 'official_source_page',
        note: 'Checked the call page.',
      });
    }
  }
  await redis.connect();
  // `cache:settings:v1:*`: settings cached from before the database was emptied (30 s).
  for (const pattern of ['login_fail:*', 'login_lock:*', 'rl:*', 'rlc:*', 'cache:settings:v1:*']) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  }
  console.log(`e2e-seed: ${emails.length} accounts ready`);
} finally {
  await prisma.$disconnect();
  await closeOwnerDb();
  await closeRedis(redis);
}
