import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { tombstoneEmail } from '../../src/modules/identity/privacy-adapter.js';
import { pairKey } from '../../src/modules/network/domain/pair.js';
import {
  allExporters,
  orderedErasers,
} from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { pseudonymFor } from '../../src/modules/privacy/index.js';
import { registerPrivacyHooks } from '../../src/modules/privacy-hooks.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S02a contract tests (PRF-08, PRF-09; D-523): identity, profiles, network, notifications
// and search erase everything of the person, keep consents and pseudonymized abuse records, take the
// person out of other people's notices, and export only the person's own data, others by name.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
registerPrivacyHooks(container);
const MODULES = ['identity', 'profiles', 'network', 'notifications', 'search'];
const now = new Date();
let a: TestUser; // the person who leaves
let b: TestUser;
let c: TestUser;

const notice = (userId: string, actorId: string, extra: Record<string, unknown> = {}) =>
  prisma.notification.create({
    data: {
      id: newId(),
      userId,
      type: 'post.liked',
      actorId,
      createdAt: now,
      lastActivityAt: now,
      ...extra,
    },
  });

async function seed() {
  a = await createVerifiedUser(container, { displayName: 'Abebe', roles: ['member', 'curator'] });
  b = await createVerifiedUser(container, { displayName: 'Bontu' });
  c = await createVerifiedUser(container, { displayName: 'Chaltu' });
  await signInAs(app, container, a);
  await prisma.consent.create({
    data: { id: newId(), userId: a.id, kind: 'terms', documentVersion: '1', grantedAt: now },
  });
  await prisma.userActivityDay.create({ data: { userId: a.id, day: '2026-11-28' } });
  await prisma.authToken.create({
    data: {
      id: newId(),
      userId: a.id,
      purpose: 'password_reset',
      tokenHash: randomUUID(),
      expiresAt: now,
    },
  });
  await prisma.profile.update({
    where: { userId: a.id },
    data: {
      headline: 'Engineer',
      avatarKey: `avatars/${a.id}.webp`,
      links: { create: { id: newId(), label: 'Site', url: 'https://example.org', position: 0 } },
      experiences: {
        create: {
          id: newId(),
          title: 'Lead',
          organization: 'Acme',
          startDate: '2024-01',
          position: 0,
        },
      },
      tags: { create: { kind: 'interest', code: 'agri' } },
    },
  });
  await prisma.connection.create({
    data: {
      id: newId(),
      requesterId: a.id,
      addresseeId: b.id,
      pairKey: pairKey(a.id, b.id),
      status: 'accepted',
      note: 'Hello Bontu',
      createdAt: now,
    },
  });
  await prisma.connectionRequestLog.create({
    data: { id: newId(), requesterId: a.id, createdAt: now },
  });
  await prisma.follow.createMany({
    data: [
      {
        id: newId(),
        followerId: a.id,
        targetType: 'user',
        targetId: b.id,
        source: 'manual',
        createdAt: now,
      },
      {
        id: newId(),
        followerId: b.id,
        targetType: 'user',
        targetId: a.id,
        source: 'manual',
        createdAt: now,
      },
    ],
  });
  await prisma.block.create({ data: { blockerId: a.id, blockedId: c.id, createdAt: now } });
  await prisma.userPreference.create({ data: { userId: a.id, settings: { digest: 'weekly' } } });
  await notice(a.id, b.id);
  // Bontu's notices: one grouped (Abebe latest, Chaltu earlier), one only by Abebe.
  const grouped = await notice(b.id, a.id, {
    groupKey: 'g1',
    actorCount: 2,
    type: 'post.commented',
  });
  await prisma.notificationActor.createMany({
    data: [
      { notificationId: grouped.id, actorId: c.id, createdAt: new Date(now.getTime() - 60_000) },
      { notificationId: grouped.id, actorId: a.id, createdAt: now },
    ],
  });
  const single = await notice(b.id, a.id);
  await prisma.searchDocument.create({
    data: { entityType: 'profile', entityId: a.id, audience: 'members', updatedAt: now },
  });
  await prisma.searchAbuseEvent.create({
    data: {
      id: newId(),
      subjectKey: `user:${a.id}`,
      userId: a.id,
      tier: 'soft',
      windowStart: now,
      lastHitAt: now,
    },
  });
  return { groupedId: grouped.id, singleId: single.id };
}

const pseudonym = () => pseudonymFor(a.id, container.config.PSEUDONYM_SECRET);
async function eraseAll() {
  for (const eraser of orderedErasers()) {
    await container.tx.run((tx) =>
      eraser.erase(tx, a.id, { pseudonym: pseudonym(), selectedUpdateIds: [], now }),
    );
  }
}

beforeEach(() => truncateAll(prisma));
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] S02a erasers', () => {
  it('registers the five modules, identity last', () => {
    const names = orderedErasers().map((e) => e.models[0]);
    expect(names.at(-1)).toBe('User');
    expect(allExporters().map((e) => e.module)).toEqual(expect.arrayContaining(MODULES));
  });

  it('plans what will go and what stays', async () => {
    await seed();
    const plans = await Promise.all(orderedErasers().map((e) => e.plan(a.id)));
    const byModule = Object.fromEntries(plans.map((p) => [p.module, p]));
    expect(byModule.identity?.kept).toEqual({ consents: 1 });
    expect(byModule.network?.deleted).toEqual({ connections: 1, follows: 2, blocks: 1 });
    expect(byModule.search?.kept).toEqual({ abuseRecords: 1 });
  });

  it('leaves no personal rows, keeps consents and pseudonymized abuse records, and can run again', async () => {
    const { groupedId, singleId } = await seed();
    await eraseAll();
    await eraseAll(); // idempotent: the purge may run a module again

    const where = { userId: a.id };
    expect(
      await Promise.all([
        prisma.session.count({ where }),
        prisma.authToken.count({ where }),
        prisma.userRole.count({ where }),
        prisma.userActivityDay.count({ where }),
        prisma.profile.count({ where }),
        prisma.profileLink.count({ where: { profileId: a.id } }),
        prisma.experience.count({ where: { profileId: a.id } }),
        prisma.profileTag.count({ where: { profileId: a.id } }),
        prisma.connection.count({ where: { OR: [{ requesterId: a.id }, { addresseeId: a.id }] } }),
        prisma.connectionRequestLog.count({ where: { requesterId: a.id } }),
        prisma.follow.count({ where: { OR: [{ followerId: a.id }, { targetId: a.id }] } }),
        prisma.block.count({ where: { OR: [{ blockerId: a.id }, { blockedId: a.id }] } }),
        prisma.notification.count({ where }),
        prisma.notificationActor.count({ where: { actorId: a.id } }),
        prisma.userPreference.count({ where }),
        prisma.searchDocument.count({ where: { entityId: a.id } }),
        prisma.searchAbuseEvent.count({ where }),
      ]),
    ).toEqual(Array(17).fill(0));

    const user = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(user).toMatchObject({
      status: 'deleted',
      email: tombstoneEmail(a.id),
      passwordHash: null,
      emailVerifiedAt: null,
    });
    expect(await prisma.consent.count({ where })).toBe(1);
    const abuse = await prisma.searchAbuseEvent.findFirstOrThrow();
    expect(abuse.userId).toBe(pseudonym());

    // Bontu's grouped notice now names Chaltu alone; the one only Abebe caused is gone.
    expect(await prisma.notification.findUnique({ where: { id: groupedId } })).toMatchObject({
      actorId: c.id,
      actorCount: 1,
    });
    expect(await prisma.notification.findUnique({ where: { id: singleId } })).toBeNull();
    // Nobody else lost anything of their own.
    expect(await prisma.profile.count({ where: { userId: { in: [b.id, c.id] } } })).toBe(2);
  });
});

describe('[PRF-09] S02a exporters', () => {
  it("exports the person's own data, others only by the name they saw", async () => {
    await seed();
    const parts = Object.fromEntries(
      await Promise.all(
        allExporters()
          .filter((e) => MODULES.includes(e.module))
          .map(async (e) => [e.module, await e.export(a.id)] as const),
      ),
    );
    expect(parts.identity?.json.account).toMatchObject({
      email: a.email,
      roles: ['member', 'curator'],
    });
    expect(parts.identity?.csv[0]?.rows).toHaveLength(1);
    expect(parts.profiles?.json.profile).toMatchObject({
      displayName: 'Abebe',
      headline: 'Engineer',
    });
    expect(parts.profiles?.files).toEqual([
      { path: 'files/profile-photo.webp', bucket: 'public', key: `avatars/${a.id}.webp` },
    ]);
    expect(parts.network?.json).toMatchObject({
      connections: [
        { person: 'Bontu', direction: 'sent', status: 'accepted', note: 'Hello Bontu' },
      ],
      follows: [{ type: 'user', name: 'Bontu' }],
      blocks: [{ person: 'Chaltu' }],
    });
    expect(parts.notifications?.json).toMatchObject({ settings: { digest: 'weekly' } });
    expect(parts.search?.json.searchLimitRecords).toHaveLength(1);

    const text = JSON.stringify(parts);
    for (const other of [b, c]) {
      expect(text).not.toContain(other.email);
      expect(text).not.toContain(other.id);
    }
  });
});
