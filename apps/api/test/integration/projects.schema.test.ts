import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.6-S02: the project tables against PostgreSQL: defaults, and everything belonging to a
// project goes with it (purge, account deletion).
const { container } = buildTestApp();
const { prisma } = container;
const now = new Date();

async function seedProject(ownerId: string) {
  const id = newId();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title: 'Soil sensors',
      summary: 'Sensors for smallholder farms.',
      type: 'startup',
      stage: 'prototype',
      primarySector: 'agritech',
      lastActivityAt: now,
      createdAt: now,
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: now } },
      tags: { create: [{ kind: 'impact', code: 'sdg_02_zero_hunger' }] },
      links: { create: [{ id: newId(), label: 'Site', url: 'https://example.com', position: 0 }] },
      media: {
        create: [
          {
            id: newId(),
            kind: 'image',
            storageKey: `projects/${id}/a.webp`,
            filename: 'a.webp',
            mime: 'image/webp',
            sizeBytes: 10,
            position: 0,
            uploadedBy: ownerId,
            createdAt: now,
          },
        ],
      },
      ipAcks: {
        create: [
          {
            id: newId(),
            userId: ownerId,
            visibility: 'members',
            noticeVersion: '0',
            createdAt: now,
          },
        ],
      },
      revisions: {
        create: [
          { id: newId(), editorId: ownerId, section: 'basics', changedFields: {}, createdAt: now },
        ],
      },
    },
  });
  return id;
}
const children = async () =>
  Promise.all([
    prisma.projectMember.count(),
    prisma.projectTag.count(),
    prisma.projectLink.count(),
    prisma.projectMedia.count(),
    prisma.projectIpAck.count(),
    prisma.projectRevision.count(),
  ]);

beforeEach(() => truncateAll(prisma));
afterAll(() => container.lifecycle.shutdown());

describe('projects schema', () => {
  it('starts as a private draft, visible to moderation, with no versions', async () => {
    const owner = await createVerifiedUser(container);
    const id = await seedProject(owner.id);
    expect(await prisma.project.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'draft',
      visibility: 'private',
      moderationStatus: 'visible',
      followersCount: 0,
      sectionVersions: {},
      deletedAt: null,
    });
  });

  it('purging a project removes all that belongs to it', async () => {
    const owner = await createVerifiedUser(container);
    const id = await seedProject(owner.id);
    expect(await children()).toEqual([1, 1, 1, 1, 1, 1]);
    await prisma.project.delete({ where: { id } });
    expect(await children()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("deleting the owner's account removes their projects", async () => {
    const owner = await createVerifiedUser(container);
    await seedProject(owner.id);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.project.count()).toBe(0);
  });
});
