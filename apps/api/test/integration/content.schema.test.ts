import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S02: the content tables against PostgreSQL: defaults, one like per person and item, and
// what goes with a post, a comment, a project and an account.
const { container } = buildTestApp();
const { prisma } = container;
const now = new Date();
let author: string;
let reader: string;

async function seedPost() {
  const id = newId();
  await prisma.post.create({
    data: {
      id,
      authorId: author,
      body: 'First sensors in the field.',
      category: 'progress',
      createdAt: now,
      links: { create: [{ id: newId(), url: 'https://example.com', position: 0 }] },
      media: {
        create: [
          {
            id: newId(),
            uploaderId: author,
            storageKey: `posts/${id}.webp`,
            width: 8,
            height: 4,
            createdAt: now,
          },
        ],
      },
    },
  });
  return id;
}

async function seedComment(targetId: string, parentId: string | null = null) {
  const id = newId();
  await prisma.comment.create({
    data: {
      id,
      authorId: reader,
      targetType: 'post',
      targetId,
      parentId,
      body: 'Nice',
      createdAt: now,
    },
  });
  return id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  author = (await createVerifiedUser(container)).id;
  reader = (await createVerifiedUser(container)).id;
});
afterAll(() => container.lifecycle.shutdown());

describe('content tables', () => {
  it('defaults: visible, no counts, not edited or deleted', async () => {
    const post = await prisma.post.findUniqueOrThrow({ where: { id: await seedPost() } });
    expect(post).toMatchObject({
      moderationStatus: 'visible',
      likeCount: 0,
      commentCount: 0,
      editedAt: null,
      deletedAt: null,
    });
  });

  it('one like per person and item', async () => {
    const postId = await seedPost();
    const like = { userId: reader, targetType: 'post' as const, targetId: postId, createdAt: now };
    await prisma.like.create({ data: like });
    await expect(prisma.like.create({ data: like })).rejects.toThrow();
    const again = await prisma.like.createMany({ data: [like], skipDuplicates: true });
    expect(again.count).toBe(0);
  });

  it('a post takes its links and images with it; a top comment its replies', async () => {
    const postId = await seedPost();
    const top = await seedComment(postId);
    await seedComment(postId, top);
    await prisma.post.delete({ where: { id: postId } });
    expect(await prisma.postLink.count()).toBe(0);
    expect(await prisma.postMedia.count()).toBe(0);
    await prisma.comment.delete({ where: { id: top } });
    expect(await prisma.comment.count()).toBe(0);
  });

  it('a project takes its updates, their images and its featured pin with it', async () => {
    const projectId = newId();
    await prisma.project.create({
      data: {
        id: projectId,
        ownerId: author,
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
        lastActivityAt: now,
        createdAt: now,
      },
    });
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: projectId } })).featureOptOut,
    ).toBe(false);
    await prisma.projectUpdate.create({
      data: {
        id: newId(),
        projectId,
        authorId: author,
        body: 'Week 1',
        createdAt: now,
        media: {
          create: [
            {
              id: newId(),
              uploaderId: author,
              storageKey: 'posts/u.webp',
              width: 1,
              height: 1,
              createdAt: now,
            },
          ],
        },
      },
    });
    await prisma.featuredProject.create({
      data: { projectId, pinnedBy: author, pinnedAt: now, reviewAt: now },
    });
    await prisma.project.delete({ where: { id: projectId } });
    expect(await prisma.projectUpdate.count()).toBe(0);
    expect(await prisma.postMedia.count()).toBe(0);
    expect(await prisma.featuredProject.count()).toBe(0);
  });

  it('an account takes its posts, comments, likes and the mentions of it with it', async () => {
    const postId = await seedPost();
    await seedComment(postId);
    await prisma.like.create({
      data: { userId: reader, targetType: 'post', targetId: postId, createdAt: now },
    });
    await prisma.mention.create({
      data: {
        id: newId(),
        sourceType: 'post',
        sourceId: postId,
        mentionedUserId: reader,
        authorId: author,
        createdAt: now,
      },
    });
    await prisma.user.delete({ where: { id: reader } });
    expect(await prisma.comment.count()).toBe(0);
    expect(await prisma.like.count()).toBe(0);
    expect(await prisma.mention.count()).toBe(0);
    await prisma.user.delete({ where: { id: author } });
    expect(await prisma.post.count()).toBe(0);
  });

  it('earlier versions keep their own rows (moderation evidence)', async () => {
    const postId = await seedPost();
    await prisma.contentRevision.create({
      data: {
        id: newId(),
        targetType: 'post',
        targetId: postId,
        body: 'Before the edit.',
        createdAt: now,
      },
    });
    await prisma.post.delete({ where: { id: postId } });
    expect(await prisma.contentRevision.count()).toBe(1);
  });
});
