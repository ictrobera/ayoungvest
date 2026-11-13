import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S11 (NET-06; D-355): picks for an empty feed.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;

const sector = (userId: string, code: string) =>
  prisma.profileTag.create({ data: { profileId: userId, kind: 'sector', code } });
const member = async (name: string, code?: string, activeDaysAgo = 1) => {
  const user = await createVerifiedUser(container, { displayName: name });
  await prisma.user.update({
    where: { id: user.id },
    data: { lastActiveAt: new Date(Date.now() - activeDaysAgo * 86_400_000) },
  });
  if (code) await sector(user.id, code);
  return user.id;
};
const project = async (
  ownerId: string,
  title: string,
  primarySector: string,
  visibility: 'members' | 'invited' = 'members',
) => {
  const id = randomUUID();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title,
      summary: `${title}.`,
      type: 'startup',
      stage: 'idea',
      primarySector,
      status: 'published',
      visibility,
      publishedAt: new Date(),
      lastActivityAt: new Date(),
      createdAt: new Date(),
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: new Date() } },
    },
  });
  return id;
};
const picks = async () => (await me.agent.get('/api/v1/feed/picks').expect(200)).body.data;

beforeEach(async () => {
  await truncateAll(prisma);
  me = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Me' }));
  await sector(me.user.id, 'agritech');
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-06] empty-feed picks', () => {
  it('people and projects sharing my sectors first, then "Active on AyoungVest"; never mine, followed or blocked', async () => {
    const farmer = await member('Farmer', 'agritech', 1);
    const banker = await member('Banker', 'fintech', 2);
    const blocked = await member('Blocked', 'agritech', 1);
    const followed = await member('Followed', 'agritech', 1);
    await prisma.block.create({
      data: { blockerId: me.user.id, blockedId: blocked, createdAt: new Date() },
    });
    await prisma.follow.create({
      data: {
        id: randomUUID(),
        followerId: me.user.id,
        targetType: 'user',
        targetId: followed,
        source: 'manual',
        createdAt: new Date(),
      },
    });
    await project(farmer, 'Soil sensors', 'agritech');
    await project(banker, 'Mobile savings', 'fintech');
    await project(farmer, 'Invited only', 'agritech', 'invited');
    await project(me.user.id, 'My own', 'agritech');
    await project(blocked, 'Blocked owner’s', 'agritech');
    const body = await picks();
    expect(body.hide).toBe(false);
    expect(
      body.members.map((m: { displayName: string; fallback: boolean }) => [
        m.displayName,
        m.fallback,
      ]),
    ).toEqual([
      ['Farmer', false],
      ['Banker', true],
    ]);
    expect(
      body.projects.map((p: { title: string; fallback: boolean }) => [p.title, p.fallback]),
    ).toEqual([
      ['Soil sensors', false],
      ['Mobile savings', true],
    ]);
    expect(body.opportunities).toEqual([]);
  });

  it('hidden once I follow 5 people or projects', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await member(`P${i}`);
      await prisma.follow.create({
        data: {
          id: randomUUID(),
          followerId: me.user.id,
          targetType: 'user',
          targetId: id,
          source: 'manual',
          createdAt: new Date(),
        },
      });
    }
    expect(await picks()).toEqual({
      hide: true,
      members: [],
      featured: [],
      projects: [],
      opportunities: [],
    });
  });
});
