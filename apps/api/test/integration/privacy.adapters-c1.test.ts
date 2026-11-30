import { randomUUID } from 'node:crypto';

import { FORMER_MEMBER_TOKEN, formatMention } from '@ayoungvest/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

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

// PP1.12-S02c1 contract tests (PRF-08, PRF-09; D-529): the person's posts go with their threads,
// their comments go or (with others' replies) become placeholders, likes go, counters follow,
// frozen evidence stays, and mentions of them anywhere become the former-member token.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
registerPrivacyHooks(container);
const now = new Date();
let a: TestUser; // the person who leaves
let b: TestUser;
let c: TestUser;

const post = async (authorId: string, body: string, counts = {}) => {
  const id = newId();
  await prisma.post.create({
    data: { id, authorId, body, category: 'general', createdAt: now, ...counts },
  });
  return id;
};
const comment = async (
  authorId: string,
  postId: string,
  body: string,
  extra: { parentId?: string; replyCount?: number; likeCount?: number } = {},
) => {
  const id = newId();
  await prisma.comment.create({
    data: { id, authorId, targetType: 'post', targetId: postId, body, createdAt: now, ...extra },
  });
  return id;
};
const like = (userId: string, targetType: 'post' | 'comment', targetId: string) =>
  prisma.like.create({ data: { userId, targetType, targetId, createdAt: now } });

const content = () => orderedErasers().find((e) => e.models.includes('Post'))!;
const erase = () =>
  container.tx.run((tx) =>
    content().erase(tx, a.id, {
      pseudonym: pseudonymFor(a.id, container.config.PSEUDONYM_SECRET),
      selectedUpdateIds: [],
      now,
    }),
  );

beforeEach(async () => {
  await truncateAll(prisma);
  a = await createVerifiedUser(container, { displayName: 'Abebe' });
  b = await createVerifiedUser(container, { displayName: 'Bontu' });
  c = await createVerifiedUser(container, { displayName: 'Chaltu' });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] S02c1 content eraser', () => {
  it('runs after projects', () => {
    const order = orderedErasers().map((e) => e.models[0]);
    expect(order.indexOf('Post')).toBe(order.indexOf('Project') + 1);
  });

  it('deletes their posts with the threads under them', async () => {
    const mine = await post(a.id, 'My news', { commentCount: 1, likeCount: 1 });
    await prisma.postMedia.create({
      data: {
        id: newId(),
        postId: mine,
        uploaderId: a.id,
        storageKey: `posts/${mine}.webp`,
        width: 1,
        height: 1,
        createdAt: now,
      },
    });
    const k = await comment(b.id, mine, 'Great');
    await like(b.id, 'post', mine);
    await like(c.id, 'comment', k);
    await erase();
    expect(await prisma.post.count({ where: { id: mine } })).toBe(0);
    expect(await prisma.comment.count({ where: { id: k } })).toBe(0);
    expect(await prisma.like.count()).toBe(0);
    expect(await prisma.postMedia.count()).toBe(0);
  });

  it('keeps a comment with others’ replies as a placeholder, deletes the rest, counters follow', async () => {
    // Bontu's post: K (Bontu) with Abebe's reply R; C1 (Abebe) with Chaltu's reply; C2 (Abebe).
    const q = await post(b.id, 'Question', { commentCount: 5, likeCount: 1 });
    const k = await comment(b.id, q, 'Answer', { replyCount: 1, likeCount: 1 });
    const r = await comment(a.id, q, 'Reply', { parentId: k });
    const c1 = await comment(a.id, q, 'Point', { replyCount: 1 });
    const kept = await comment(c.id, q, 'Indeed', { parentId: c1 });
    const c2 = await comment(a.id, q, 'Aside');
    await like(a.id, 'post', q);
    await like(a.id, 'comment', k);
    const caseId = newId();
    await prisma.contentRevision.createMany({
      data: [
        {
          id: newId(),
          targetType: 'comment',
          targetId: c2,
          body: 'evidence',
          frozenForCaseId: caseId,
          createdAt: now,
        },
        { id: newId(), targetType: 'comment', targetId: r, body: 'old reply', createdAt: now },
      ],
    });

    await erase();
    await erase(); // safe to run again

    expect(await prisma.post.findUniqueOrThrow({ where: { id: q } })).toMatchObject({
      commentCount: 2,
      likeCount: 0,
    });
    expect(await prisma.comment.findUniqueOrThrow({ where: { id: k } })).toMatchObject({
      replyCount: 0,
      likeCount: 0,
    });
    const placeholder = await prisma.comment.findUniqueOrThrow({ where: { id: c1 } });
    expect(placeholder.body).toBe('');
    expect(placeholder.deletedAt).not.toBeNull();
    expect(await prisma.comment.count({ where: { id: { in: [r, c2] } } })).toBe(0);
    expect(await prisma.comment.count({ where: { id: kept } })).toBe(1);
    expect(await prisma.like.count({ where: { userId: a.id } })).toBe(0);
    // The frozen version stays as evidence; the ordinary history goes.
    expect((await prisma.contentRevision.findMany()).map((v) => v.body)).toEqual(['evidence']);
  });

  it('rewrites mentions of them everywhere to the former-member token', async () => {
    const tokenA = formatMention('Abebe', a.id);
    const tokenC = formatMention('Chaltu', c.id);
    const q = await post(b.id, `Thanks ${tokenA} and ${tokenC}`);
    const k = await comment(c.id, q, `cc ${tokenA}`);
    await prisma.mention.createMany({
      data: [
        {
          id: newId(),
          sourceType: 'post',
          sourceId: q,
          mentionedUserId: a.id,
          authorId: b.id,
          createdAt: now,
        },
        {
          id: newId(),
          sourceType: 'post',
          sourceId: q,
          mentionedUserId: c.id,
          authorId: b.id,
          createdAt: now,
        },
      ],
    });
    await prisma.contentRevision.create({
      data: { id: newId(), targetType: 'post', targetId: q, body: `Hi ${tokenA}`, createdAt: now },
    });
    await erase();
    expect((await prisma.post.findUniqueOrThrow({ where: { id: q } })).body).toBe(
      `Thanks ${FORMER_MEMBER_TOKEN} and ${tokenC}`,
    );
    expect((await prisma.comment.findUniqueOrThrow({ where: { id: k } })).body).toBe(
      `cc ${FORMER_MEMBER_TOKEN}`,
    );
    expect((await prisma.contentRevision.findFirstOrThrow()).body).toBe(
      `Hi ${FORMER_MEMBER_TOKEN}`,
    );
    expect((await prisma.mention.findMany()).map((m) => m.mentionedUserId)).toEqual([c.id]);
  });
});

describe('[PRF-09] S02c1 content exporter', () => {
  it('exports their own posts, comments and likes, nobody else’s text', async () => {
    const mine = await post(a.id, 'My news');
    await prisma.postLink.create({
      data: { id: newId(), postId: mine, url: 'https://example.org', position: 0 },
    });
    const q = await post(b.id, 'Private thoughts of Bontu');
    await comment(a.id, q, 'My comment');
    await comment(b.id, q, 'Bontu reply text');
    await like(a.id, 'post', q);
    const part = await allExporters()
      .find((e) => e.module === 'content')!
      .export(a.id);
    expect(part.json).toMatchObject({
      posts: [{ body: 'My news', links: ['https://example.org'] }],
      comments: [{ body: 'My comment', on: 'post', reply: false, hiddenOrRemoved: false }],
      likes: [{ on: 'post' }],
    });
    const text = JSON.stringify(part);
    expect(text).not.toContain('Bontu');
    expect(text).not.toContain(b.id);
  });
});

describe('S02c2 "Former member" in API answers', () => {
  it('marks a purged author as former (placeholder comment), others not', async () => {
    const q = await post(b.id, 'Question', { commentCount: 2 });
    const c1 = await comment(a.id, q, 'Point', { replyCount: 1 });
    await comment(c.id, q, 'Indeed', { parentId: c1 });
    for (const eraser of orderedErasers()) {
      await container.tx.run((tx) =>
        eraser.erase(tx, a.id, {
          pseudonym: pseudonymFor(a.id, container.config.PSEUDONYM_SECRET),
          selectedUpdateIds: [],
          now,
        }),
      );
    }
    const reader = await signInAs(app, container, b);
    const res = await reader.agent
      .get(`/api/v1/comments?targetType=post&targetId=${q}`)
      .expect(200);
    const top = (
      res.body.data as { id: string; author: { former?: boolean; displayName: string } }[]
    ).find((x) => x.id === c1);
    expect(top?.author).toMatchObject({ former: true, displayName: '' });
    const post200 = await reader.agent.get(`/api/v1/posts/${q}`).expect(200);
    expect(post200.body.data.author).toMatchObject({ displayName: 'Bontu', former: false });
  });
});
