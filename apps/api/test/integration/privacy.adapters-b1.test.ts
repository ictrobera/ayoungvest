import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { removeProjectUpdates } from '../../src/modules/content/index.js';
import {
  allExporters,
  orderedErasers,
} from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { pseudonymFor } from '../../src/modules/privacy/index.js';
import { registerPrivacyHooks } from '../../src/modules/privacy-hooks.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S02b1 contract tests (PRF-08; P1.6, P1.7; D-c, D-d, D-525): solo projects deleted with
// everything on them (or held by an open case), shared ones transferred, drafts to the
// longest-serving member, published ones without an admin archived; teams left silently; kept
// records pseudonymized; chosen updates removed with their discussion; safe to run twice. S02b2:
// the export (D-527): owned projects in full, others by title, the person's own records always.
const { container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
registerPrivacyHooks(container);
const now = new Date();
const ago = (ms: number) => new Date(now.getTime() - ms);
type Permission = 'admin' | 'editor' | 'member';
let a: TestUser; // the person who leaves
let b: TestUser;
let c: TestUser;
let d: TestUser;

async function project(
  ownerId: string,
  team: { userId: string; permission: Permission; joinedAt?: Date }[] = [],
  status: 'draft' | 'published' = 'published',
) {
  const id = newId();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title: `Project ${id.slice(-4)}`,
      summary: 'A project.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status,
      publishedAt: status === 'published' ? now : null,
      lastActivityAt: now,
      createdAt: now,
      members: {
        create: [
          { userId: ownerId, permission: 'owner', joinedAt: ago(100_000) },
          ...team.map((m, i) => ({ joinedAt: ago(50_000 - i * 1_000), ...m })),
        ],
      },
    },
  });
  return id;
}

const update = async (projectId: string, authorId: string) => {
  const id = newId();
  await prisma.projectUpdate.create({
    data: { id, projectId, authorId, body: 'News', createdAt: now },
  });
  await prisma.postMedia.create({
    data: {
      id: newId(),
      projectUpdateId: id,
      uploaderId: authorId,
      storageKey: `updates/${id}.webp`,
      width: 10,
      height: 10,
      createdAt: now,
    },
  });
  return id;
};

/** Others' discussion on an update: a comment, a reply, likes, a mention and edit history. */
async function discussion(updateId: string, frozenCaseId: string | null = null) {
  const comment = newId();
  const reply = newId();
  const on = { targetType: 'project_update' as const, targetId: updateId };
  await prisma.comment.create({
    data: { id: comment, authorId: b.id, body: 'Nice', createdAt: now, ...on },
  });
  await prisma.comment.create({
    data: { id: reply, authorId: c.id, parentId: comment, body: 'Agreed', createdAt: now, ...on },
  });
  await prisma.like.createMany({
    data: [
      { userId: b.id, createdAt: now, ...on },
      { userId: c.id, targetType: 'comment', targetId: comment, createdAt: now },
    ],
  });
  await prisma.mention.create({
    data: {
      id: newId(),
      sourceType: 'comment',
      sourceId: comment,
      mentionedUserId: c.id,
      authorId: b.id,
      createdAt: now,
    },
  });
  await prisma.contentRevision.createMany({
    data: [
      { id: newId(), body: 'old', createdAt: now, ...on },
      {
        id: newId(),
        targetType: 'comment',
        targetId: comment,
        body: 'evidence',
        frozenForCaseId: frozenCaseId,
        createdAt: now,
      },
    ],
  });
  return { comment, reply };
}

const leftOn = async (updateId: string, commentId: string) => ({
  comments: await prisma.comment.count({ where: { targetId: updateId } }),
  likes: await prisma.like.count({ where: { targetId: { in: [updateId, commentId] } } }),
  mentions: await prisma.mention.count({ where: { sourceId: commentId } }),
  revisions: await prisma.contentRevision.count({
    where: { targetId: { in: [updateId, commentId] } },
  }),
  media: await prisma.postMedia.count({ where: { projectUpdateId: updateId } }),
});

const openCase = (targetId: string) =>
  prisma.moderationCase.create({
    data: { id: newId(), targetType: 'project', targetId, queue: 'moderation', openedAt: now },
  });

const pseudonym = () => pseudonymFor(a.id, container.config.PSEUDONYM_SECRET);
const projectsEraser = () => orderedErasers().find((e) => e.models.includes('Project'))!;
const erase = (selectedUpdateIds: string[] = []) =>
  container.tx.run((tx) =>
    projectsEraser().erase(tx, a.id, { pseudonym: pseudonym(), selectedUpdateIds, now }),
  );
const eventsOf = async (type: string) =>
  (await prisma.outboxEvent.findMany({ where: { type } })).map((e) => e.payload);

beforeEach(async () => {
  await truncateAll(prisma);
  a = await createVerifiedUser(container, { displayName: 'Abebe' });
  b = await createVerifiedUser(container, { displayName: 'Bontu' });
  c = await createVerifiedUser(container, { displayName: 'Chaltu' });
  d = await createVerifiedUser(container, { displayName: 'Dawit' });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] S02b1 projects eraser', () => {
  it('runs first and plans solo deletions, shared transfers and kept updates', async () => {
    expect(orderedErasers()[0]).toBe(projectsEraser());
    const solo = await project(a.id);
    const shared = await project(a.id, [{ userId: b.id, permission: 'admin' }]);
    await update(shared, a.id);
    const plan = await projectsEraser().plan(a.id);
    expect(plan.deleted).toEqual({ soloProjects: 1, memberships: 0 });
    expect(plan.kept).toEqual({ sharedProjects: 1, sharedProjectUpdates: 0 });
    expect(plan.soloProjects?.map((p) => p.id)).toEqual([solo]);
  });

  it('deletes a solo project with its files, follows and the discussion on its updates', async () => {
    const solo = await project(a.id);
    await prisma.projectMedia.create({
      data: {
        id: newId(),
        projectId: solo,
        kind: 'image',
        storageKey: `projects/${solo}.webp`,
        filename: 'a.webp',
        mime: 'image/webp',
        sizeBytes: 1,
        position: 0,
        uploadedBy: a.id,
        createdAt: now,
      },
    });
    await prisma.follow.create({
      data: {
        id: newId(),
        followerId: b.id,
        targetType: 'project',
        targetId: solo,
        source: 'manual',
        createdAt: now,
      },
    });
    const u = await update(solo, a.id);
    const { comment } = await discussion(u);
    await erase();
    await erase();
    expect(await prisma.project.count({ where: { id: solo } })).toBe(0);
    expect(await prisma.follow.count({ where: { targetId: solo } })).toBe(0);
    expect(await leftOn(u, comment)).toEqual({
      comments: 0,
      likes: 0,
      mentions: 0,
      revisions: 0,
      media: 0,
    });
    expect(await eventsOf('ProjectDeleted')).toEqual([
      { projectId: solo, actorId: a.id, teamIds: [] },
    ]);
  });

  it('only marks a solo project under an open case as deleted; frozen evidence stays', async () => {
    const held = await project(a.id);
    const kase = await openCase(held);
    const u = await update(held, a.id);
    await discussion(u, kase.id);
    await erase();
    expect(
      (await prisma.project.findUniqueOrThrow({ where: { id: held } })).deletedAt,
    ).not.toBeNull();
    expect(await prisma.projectUpdate.count({ where: { id: u } })).toBe(1);
  });

  it('passes shared projects on: admin first, a draft to the longest-serving member, else archived', async () => {
    const withAdmin = await project(a.id, [
      { userId: c.id, permission: 'editor', joinedAt: ago(90_000) },
      { userId: b.id, permission: 'admin', joinedAt: ago(10_000) },
    ]);
    const draft = await project(a.id, [{ userId: c.id, permission: 'member' }], 'draft');
    const noAdmin = await project(a.id, [{ userId: d.id, permission: 'editor' }]);
    await erase();
    const owner = async (id: string) => prisma.project.findUniqueOrThrow({ where: { id } });
    expect(await owner(withAdmin)).toMatchObject({ ownerId: b.id, status: 'published' });
    expect(await owner(draft)).toMatchObject({ ownerId: c.id, status: 'draft' });
    expect(await owner(noAdmin)).toMatchObject({ ownerId: a.id, status: 'archived' });
    expect(await prisma.projectMember.count({ where: { userId: a.id } })).toBe(0);
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: withAdmin, userId: b.id } },
      }),
    ).toMatchObject({ permission: 'owner' });
    expect(await eventsOf('ProjectOwnerAccountDeleted')).toEqual(
      expect.arrayContaining([
        { projectId: withAdmin, newOwnerId: b.id },
        { projectId: draft, newOwnerId: c.id },
      ]),
    );
    expect(await eventsOf('ProjectArchived')).toHaveLength(1);
  });

  it('leaves other teams, removes requests and offers, pseudonymizes kept records, deletes only chosen updates', async () => {
    const bs = await project(b.id, [{ userId: a.id, permission: 'editor' }]);
    const cs = await project(c.id);
    await prisma.projectJoinRequest.create({
      data: { id: newId(), projectId: cs, userId: a.id, roleTitle: 'Dev', createdAt: now },
    });
    await prisma.projectJoinRequest.create({
      data: {
        id: newId(),
        projectId: bs,
        userId: d.id,
        roleTitle: 'Ops',
        respondedBy: a.id,
        createdAt: now,
      },
    });
    await prisma.projectInvitation.createMany({
      data: [
        {
          id: newId(),
          projectId: cs,
          inviteeId: a.id,
          invitedBy: c.id,
          permission: 'member',
          createdAt: now,
        },
        {
          id: newId(),
          projectId: bs,
          inviteeId: d.id,
          invitedBy: a.id,
          permission: 'member',
          createdAt: now,
        },
      ],
    });
    await prisma.projectOwnershipOffer.create({
      data: { id: newId(), projectId: bs, fromUserId: b.id, toUserId: a.id, createdAt: now },
    });
    await prisma.emailInviteAttempt.create({
      data: {
        id: newId(),
        inviterId: a.id,
        projectId: bs,
        emailHash: 'h',
        matched: false,
        createdAt: now,
      },
    });
    await prisma.projectRevision.create({
      data: {
        id: newId(),
        projectId: bs,
        editorId: a.id,
        section: 'basics',
        changedFields: {},
        createdAt: now,
      },
    });
    await prisma.projectIpAck.create({
      data: {
        id: newId(),
        projectId: bs,
        userId: a.id,
        visibility: 'members',
        noticeVersion: '1',
        createdAt: now,
      },
    });
    await prisma.featuredProject.create({
      data: { projectId: bs, pinnedBy: a.id, pinnedAt: now, reviewAt: now },
    });
    const kept = await update(bs, a.id);
    const chosen = await update(bs, a.id);
    const othersOwn = await update(bs, b.id);
    const { comment } = await discussion(chosen);

    await erase([chosen, othersOwn]);
    await erase([chosen, othersOwn]);

    expect(
      await Promise.all([
        prisma.projectMember.count({ where: { userId: a.id } }),
        prisma.projectJoinRequest.count({ where: { userId: a.id } }),
        prisma.projectInvitation.count({ where: { inviteeId: a.id } }),
        prisma.projectOwnershipOffer.count(),
        prisma.emailInviteAttempt.count(),
      ]),
    ).toEqual([0, 0, 0, 0, 0]);
    const p = pseudonym();
    expect((await prisma.projectRevision.findFirstOrThrow()).editorId).toBe(p);
    expect((await prisma.projectIpAck.findFirstOrThrow()).userId).toBe(p);
    expect((await prisma.featuredProject.findFirstOrThrow()).pinnedBy).toBe(p);
    expect((await prisma.projectInvitation.findFirstOrThrow()).invitedBy).toBe(p);
    expect((await prisma.projectJoinRequest.findFirstOrThrow()).respondedBy).toBe(p);
    // Only the person's own chosen update goes; the kept one stays as "Former member".
    expect(
      (await prisma.projectUpdate.findMany({ where: { projectId: bs } })).map((u) => u.id).sort(),
    ).toEqual([kept, othersOwn].sort());
    expect(await leftOn(chosen, comment)).toEqual({
      comments: 0,
      likes: 0,
      mentions: 0,
      revisions: 0,
      media: 0,
    });
  });
});

describe('the nightly project purge (D-525)', () => {
  it("removes a project's updates with their discussion", async () => {
    const p = await project(b.id);
    const u = await update(p, b.id);
    const { comment } = await discussion(u);
    await removeProjectUpdates(container, p);
    expect(await leftOn(u, comment)).toEqual({
      comments: 0,
      likes: 0,
      mentions: 0,
      revisions: 0,
      media: 0,
    });
  });
});

describe('[PRF-09] S02b2 projects exporter (D-527)', () => {
  const exportOf = () =>
    allExporters()
      .find((e) => e.module === 'projects')!
      .export(a.id);

  it('exports owned projects in full and others by title, the team by name only', async () => {
    const mine = await project(a.id, [{ userId: b.id, permission: 'admin' }]);
    await prisma.project.update({ where: { id: mine }, data: { problem: 'Dry wells' } });
    await prisma.projectMedia.create({
      data: {
        id: newId(),
        projectId: mine,
        kind: 'document',
        storageKey: `projects/${mine}/plan`,
        filename: 'plan.pdf',
        mime: 'application/pdf',
        sizeBytes: 10,
        position: 0,
        uploadedBy: a.id,
        createdAt: now,
      },
    });
    const theirs = await project(c.id, [{ userId: a.id, permission: 'editor' }]);
    await prisma.project.update({ where: { id: theirs }, data: { problem: 'Secret plan' } });
    const u = await update(theirs, a.id);
    await prisma.projectJoinRequest.create({
      data: {
        id: newId(),
        projectId: mine,
        userId: a.id,
        roleTitle: 'Dev',
        message: 'Let me in',
        declineNote: 'Not now',
        respondedBy: b.id,
        createdAt: now,
      },
    });
    await prisma.projectOwnershipOffer.create({
      data: { id: newId(), projectId: mine, fromUserId: a.id, toUserId: b.id, createdAt: now },
    });
    await prisma.projectRevision.create({
      data: {
        id: newId(),
        projectId: theirs,
        editorId: a.id,
        section: 'basics',
        changedFields: { title: { before: 'x', after: 'y' } },
        createdAt: now,
      },
    });

    const part = await exportOf();
    expect(part.json.ownedProjects).toEqual([
      expect.objectContaining({
        problem: 'Dry wells',
        team: [
          expect.objectContaining({ person: 'you', permission: 'owner' }),
          expect.objectContaining({ person: 'Bontu', permission: 'admin' }),
        ],
        files: [expect.objectContaining({ path: `files/projects/${mine}/1-plan.pdf` })],
      }),
    ]);
    expect(part.json.memberships).toHaveLength(2);
    expect(part.json.joinRequests).toEqual([
      expect.objectContaining({ message: 'Let me in', declineNote: 'Not now' }),
    ]);
    expect(part.json.ownershipOffers).toEqual([
      expect.objectContaining({ direction: 'offered', person: 'Bontu' }),
    ]);
    expect(part.json.edits).toEqual([expect.objectContaining({ section: 'basics' })]);
    expect(part.files).toEqual(
      expect.arrayContaining([
        {
          path: `files/projects/${mine}/1-plan.pdf`,
          bucket: 'private',
          key: `projects/${mine}/plan`,
        },
        { path: `files/updates/${u}/1.webp`, bucket: 'private', key: `updates/${u}.webp` },
      ]),
    );
    const text = JSON.stringify(part);
    expect(text).not.toContain('Secret plan'); // someone else's project content
    for (const other of [b, c]) {
      expect(text).not.toContain(other.email);
      expect(text).not.toContain(other.id); // never who answered, offered or edited
    }
  });
});
