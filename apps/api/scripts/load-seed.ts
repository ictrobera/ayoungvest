// The load-test data set (PP1.14-S08, D-601; plan T3): 10,000 users, 3,000 published projects,
// 200,000 posts, 500,000 likes, 1,000 opportunities and 50,000 connections, in the local
// `ayoungvest_load` database only (run through with-load-db.mjs). Synthetic and deterministic: a
// seeded generator, names like "Load User 0042", `@example.com` addresses. The first 200 users
// (load-0001…load-0200@example.com) sign in with LOAD_PASSWORD; load-0001 is also an admin.
// Usage: node scripts/with-load-db.mjs npx tsx --conditions=development scripts/load-seed.ts
import { POST_CATEGORIES, PROJECT_STAGES, PROJECT_TYPES, SECTORS } from '@ayoungvest/shared/vocab';

import { loadName } from '../../../load/names.mjs';
import { loadConfig } from '../src/config/env.js';
import { buildContainer } from '../src/container.js';
import { Argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2.hasher.js';
import { hubService, opportunityImport } from '../src/modules/opportunities/index.js';
import { newId } from '../src/shared/domain/ids.js';

export const LOAD_PASSWORD = process.env.LOAD_PASSWORD ?? 'load test password, local only';
const SIZE = {
  users: 10_000,
  signIn: 200,
  projects: 3_000,
  posts: 200_000,
  likes: 500_000,
  opportunities: 1_000,
  connections: 50_000,
};
const BATCH = 5_000;
const DAY = 86_400_000;

// mulberry32: the same data on every run.
let state = 0x5eed;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const pad = (n: number) => String(n).padStart(4, '0');

async function inBatches<T>(rows: T[], write: (batch: T[]) => Promise<unknown>, label: string) {
  for (let i = 0; i < rows.length; i += BATCH) {
    await write(rows.slice(i, i + BATCH));
    process.stdout.write(`\r${label}: ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
  process.stdout.write('\n');
}

const container = buildContainer(loadConfig(), { service: 'worker' });
const { prisma } = container;
const now = Date.now();
const ago = (days: number) => new Date(now - random() * days * DAY);

if ((await prisma.user.count()) > 0) {
  console.error('load-seed: the load database already has users; run `npm run load:reset` first.');
  process.exit(1);
}

// Users, roles and profiles.
const hash = await new Argon2PasswordHasher().hash(LOAD_PASSWORD);
const users = Array.from({ length: SIZE.users }, (_, i) => ({
  id: newId(),
  email: `load-${pad(i + 1)}@example.com`,
  emailNormalized: `load-${pad(i + 1)}@example.com`,
  emailVerifiedAt: ago(365),
  passwordHash: i < SIZE.signIn ? hash : null,
  createdAt: ago(365),
}));
const ids = users.map((u) => u.id);
await inBatches(users, (batch) => prisma.user.createMany({ data: batch }), 'users');
await inBatches(
  [
    ...ids.map((userId) => ({ userId, role: 'member' as const })),
    { userId: ids[0]!, role: 'admin' as const },
  ],
  (batch) => prisma.userRole.createMany({ data: batch }),
  'roles',
);
await inBatches(
  ids.map((userId, i) => ({
    userId,
    displayName: loadName(i + 1),
    headline: random() < 0.7 ? `Building in ${pick(SECTORS)}` : null,
    city: random() < 0.6 ? pick(['Addis Ababa', 'Adama', 'Bahir Dar', 'Hawassa', 'Mekelle']) : null,
    countryCode: 'ET',
    visibility: random() < 0.5 ? ('public' as const) : ('members' as const),
    onboardingCompletedAt: ago(365),
  })),
  (batch) => prisma.profile.createMany({ data: batch }),
  'profiles',
);

// Connections: accepted pairs, each pair once.
const pairs = new Set<string>();
const connections: {
  id: string;
  requesterId: string;
  addresseeId: string;
  pairKey: string;
  status: 'accepted';
  createdAt: Date;
  respondedAt: Date;
}[] = [];
while (connections.length < SIZE.connections) {
  const a = pick(ids);
  const b = pick(ids);
  if (a === b) continue;
  const key = a < b ? `${a}:${b}` : `${b}:${a}`;
  if (pairs.has(key)) continue;
  pairs.add(key);
  const at = ago(300);
  connections.push({
    id: newId(),
    requesterId: a,
    addresseeId: b,
    pairKey: key,
    status: 'accepted',
    createdAt: at,
    respondedAt: at,
  });
}
await inBatches(
  connections,
  (batch) => prisma.connection.createMany({ data: batch }),
  'connections',
);

// Published projects with their owners as members.
const projects = Array.from({ length: SIZE.projects }, (_, i) => {
  const created = ago(300);
  return {
    id: newId(),
    ownerId: pick(ids),
    title: `Load project ${pad(i + 1)}`,
    summary: `A synthetic project for the load test, number ${i + 1}.`,
    type: pick(PROJECT_TYPES),
    stage: pick(PROJECT_STAGES),
    primarySector: pick(SECTORS),
    status: 'published' as const,
    visibility: random() < 0.7 ? ('public_summary' as const) : ('members' as const),
    visibilitySetAt: created,
    publishedAt: created,
    lastActivityAt: created,
    createdAt: created,
  };
});
await inBatches(projects, (batch) => prisma.project.createMany({ data: batch }), 'projects');
await inBatches(
  projects.map((p) => ({
    projectId: p.id,
    userId: p.ownerId,
    permission: 'owner' as const,
    joinedAt: p.createdAt,
  })),
  (batch) => prisma.projectMember.createMany({ data: batch }),
  'project members',
);

// Posts and likes. The likes are drawn first, so each post is written with its count (no raw SQL
// afterwards: the PORT-01 check covers scripts too, D-603).
const posts = Array.from({ length: SIZE.posts }, (_, i) => ({
  id: newId(),
  authorId: pick(ids),
  body: `Load post ${i + 1}: progress notes for the week.`,
  category: pick(POST_CATEGORIES),
  likeCount: 0,
  createdAt: ago(90),
}));
const liked = new Set<string>();
const likes: { userId: string; targetType: 'post'; targetId: string; createdAt: Date }[] = [];
while (likes.length < SIZE.likes) {
  const userId = pick(ids);
  const post = pick(posts);
  const key = `${userId}:${post.id}`;
  if (liked.has(key)) continue;
  liked.add(key);
  post.likeCount += 1;
  likes.push({ userId, targetType: 'post', targetId: post.id, createdAt: ago(90) });
}
await inBatches(posts, (batch) => prisma.post.createMany({ data: batch }), 'posts');
await inBatches(likes, (batch) => prisma.like.createMany({ data: batch }), 'likes');

// Opportunities, through the Hub's own services (like the e2e seed).
const hub = opportunityImport({
  prisma,
  tx: container.tx,
  displayNames: container.displayNames,
  clock: container.clock,
  events: container.events,
  config: { REQUIRE_SECOND_CURATOR: false },
});
const curator = {
  userId: ids[0]!,
  roles: ['member', 'admin'],
  emailVerified: true,
  status: 'active',
} as const;
await hub.sources.create(curator, {
  name: 'Load Foundation',
  domains: ['example.org'],
  permittedUse: 'link_and_summary',
  termsUrl: 'https://example.org/terms',
  termsNote: 'Synthetic source for the load test.',
  termsCheckedAt: new Date(now).toISOString().slice(0, 10),
});
const sourceId = (await hub.sourceIdByName('Load Foundation'))!;
const nextYear = new Date(now).getUTCFullYear() + 1;
const listingIds: string[] = [];
for (let i = 0; i < SIZE.opportunities; i += 1) {
  const id = await hub.curation.save(curator, null, {
    fields: {
      title: `Load opportunity ${pad(i + 1)}`,
      organizationName: 'Load Foundation',
      type: 'grant',
      sourceId,
      sourceUrl: `https://example.org/calls/load-${i + 1}`,
      applicationUrl: null,
      eligibleGeography: ['east_africa'],
      rolling: false,
      deadline: `${nextYear}-0${1 + (i % 9)}-15`,
      deadlineTimezone: 'Africa/Nairobi',
      publicationDate: null,
      description: 'A synthetic call for the load test.',
      eligibility: null,
      benefits: 'USD 10,000',
      requirements: null,
      unconfirmedFields: [],
      sectors: [pick(SECTORS)],
      stages: [pick(PROJECT_STAGES)],
    },
  });
  await hub.lifecycle.publish(curator, id);
  listingIds.push(id);
  if (i % 2 === 0) {
    await hub.verification.verify(curator, id, {
      method: 'official_source_page',
      note: 'Synthetic.',
    });
  }
  if ((i + 1) % 100 === 0)
    process.stdout.write(`\ropportunities: ${i + 1} / ${SIZE.opportunities}`);
}
process.stdout.write('\n');
// The Hub searches its own index, which the worker fills from outbox events; no worker runs here.
const hubIndex = hubService(container);
for (const id of listingIds) await hubIndex.index(id);
console.log(`hub index: ${listingIds.length} listings`);

console.log('load-seed: done. Next: npm run search:reindex (through with-load-db.mjs).');
await container.lifecycle.shutdown();
