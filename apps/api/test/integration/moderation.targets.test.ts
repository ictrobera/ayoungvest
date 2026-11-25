import { REPORTABLE_NOW } from '@ayoungvest/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { missingTargets } from '../../src/modules/moderation/application/registry.js';
import {
  moderationHolds,
  moderationTarget,
  type SignedIn,
  type StatusChange,
} from '../../src/modules/moderation/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S02a: every reportable item is resolved through its module's moderation target — facts
// (owner, status), who may report it now (D-456, D-457), the snapshot (text, links, images; D-455,
// D-457) and the content effect — and an open case holds the item's purges.
const { container } = buildTestApp();
const { prisma } = container;
const now = new Date();
const member = (userId: string): SignedIn => ({
  userId,
  roles: ['member'],
  emailVerified: true,
  status: 'active',
});
const hide: StatusChange = {
  status: 'hidden',
  hiddenBy: 'moderation',
  actorId: 'mod',
  reason: 'Spam',
};
let author: string;
let other: string;
let projectId: string;

async function seedPost() {
  const id = newId();
  await prisma.post.create({
    data: {
      id,
      authorId: author,
      body: 'Join our pilot',
      category: 'progress',
      createdAt: now,
      links: { create: [{ id: newId(), url: 'https://example.org/pilot', position: 0 }] },
      media: {
        create: [
          {
            id: newId(),
            uploaderId: author,
            storageKey: 'posts/a.webp',
            width: 1,
            height: 1,
            createdAt: now,
          },
        ],
      },
    },
  });
  return id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  author = (await createVerifiedUser(container, { displayName: 'Author' })).id;
  other = (await createVerifiedUser(container, { displayName: 'Other' })).id;
  projectId = newId();
  await prisma.project.create({
    data: {
      id: projectId,
      ownerId: author,
      title: 'Soil sensors',
      summary: 'Sensors for farms.',
      problem: 'Dry soil.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility: 'members',
      publishedAt: now,
      lastActivityAt: now,
      createdAt: now,
      updatedAt: now,
      members: { create: [{ userId: author, permission: 'owner', joinedAt: now }] },
      links: { create: [{ id: newId(), label: 'Site', url: 'https://soil.example', position: 0 }] },
    },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('moderation targets', () => {
  it('every item that can be reported now has a target', () => {
    expect(missingTargets()).toEqual([]);
    for (const type of REPORTABLE_NOW) expect(moderationTarget(type)).toBeDefined();
  });

  it('a post: owner and status, reportable by a member who can see it, snapshot, hiding', async () => {
    const id = await seedPost();
    const post = moderationTarget('post');
    expect(await post.facts(id)).toEqual({ ownerId: author, status: 'visible' });
    expect(await post.canReport(member(other), id)).toBe(true);
    expect(await post.snapshot(id)).toEqual({
      title: null,
      text: 'Join our pilot',
      links: ['https://example.org/pilot'],
      images: [{ bucket: 'private', key: 'posts/a.webp' }],
    });
    await container.tx.run((tx) => post.setStatus!(tx, id, hide));
    expect(await prisma.post.findUniqueOrThrow({ where: { id } })).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'moderation',
    });
    expect(await post.canReport(member(other), id)).toBe(false); // no longer visible to others
    await container.tx.run((tx) =>
      post.setStatus!(tx, id, { ...hide, status: 'visible', hiddenBy: null }),
    );
    expect((await prisma.post.findUniqueOrThrow({ where: { id } })).hiddenBy).toBeNull();
  });

  it('deleted items are missing', async () => {
    const id = await seedPost();
    await prisma.post.update({ where: { id }, data: { deletedAt: now } });
    expect(await moderationTarget('post').facts(id)).toBeNull();
    expect(await moderationTarget('post').snapshot(id)).toBeNull();
  });

  it('a comment and a project update belong to their authors', async () => {
    const postId = await seedPost();
    const commentId = newId();
    await prisma.comment.create({
      data: {
        id: commentId,
        authorId: other,
        targetType: 'post',
        targetId: postId,
        body: 'Nice',
        createdAt: now,
      },
    });
    const comment = moderationTarget('comment');
    expect(await comment.facts(commentId)).toEqual({ ownerId: other, status: 'visible' });
    expect(await comment.canReport(member(author), commentId)).toBe(true);
    expect((await comment.snapshot(commentId))?.text).toBe('Nice');

    const updateId = newId();
    await prisma.projectUpdate.create({
      data: { id: updateId, projectId, authorId: author, body: 'Week 1', createdAt: now },
    });
    const update = moderationTarget('project_update');
    expect(await update.facts(updateId)).toEqual({ ownerId: author, status: 'visible' });
    expect(await update.canReport(member(other), updateId)).toBe(true);
  });

  it('a project: the owner, its text, links and images; a private project is not reportable', async () => {
    await prisma.projectMedia.create({
      data: {
        id: newId(),
        projectId,
        kind: 'image',
        storageKey: 'projects/p.webp',
        filename: 'p.webp',
        mime: 'image/webp',
        sizeBytes: 1,
        position: 0,
        uploadedBy: author,
        createdAt: now,
      },
    });
    const project = moderationTarget('project');
    expect(await project.facts(projectId)).toEqual({ ownerId: author, status: 'visible' });
    expect(await project.snapshot(projectId)).toEqual({
      title: 'Soil sensors',
      text: 'Sensors for farms.\n\nDry soil.',
      links: ['https://soil.example'],
      images: [{ bucket: 'private', key: 'projects/p.webp' }],
    });
    expect(await project.canReport(member(other), projectId)).toBe(true);
    await prisma.project.update({ where: { id: projectId }, data: { visibility: 'private' } });
    expect(await project.canReport(member(other), projectId)).toBe(false);
  });

  it('a profile: name, headline, bio and photo (D-455), with its status (S02c)', async () => {
    await prisma.profile.update({
      where: { userId: author },
      data: { headline: 'Founder', bio: 'Farmer', avatarKey: 'avatars/a.webp' },
    });
    const profile = moderationTarget('profile');
    expect(await profile.facts(author)).toEqual({ ownerId: author, status: 'visible' });
    expect(await profile.canReport(member(other), author)).toBe(true);
    expect(await profile.snapshot(author)).toEqual({
      title: 'Author',
      text: 'Founder\n\nFarmer',
      links: [],
      images: [{ bucket: 'public', key: 'avatars/a.webp' }],
    });
    expect(profile.setStatus).toBeDefined(); // since S02c
  });

  it('a connection-request note: only its recipient, while the request is pending (D-456)', async () => {
    const id = newId();
    await prisma.connection.create({
      data: {
        id,
        requesterId: author,
        addresseeId: other,
        pairKey: [author, other].sort().join(':'),
        note: 'Buy my course',
        status: 'pending',
        createdAt: now,
      },
    });
    const note = moderationTarget('connection_request_note');
    expect(await note.facts(id)).toEqual({ ownerId: author, status: 'visible' });
    expect(await note.canReport(member(other), id)).toBe(true);
    expect(await note.canReport(member(author), id)).toBe(false); // the writer
    await prisma.connection.update({
      where: { id },
      data: { status: 'accepted', respondedAt: now },
    });
    expect(await note.canReport(member(other), id)).toBe(false);
  });

  it('a join-request message: the deciders; a decline note: the person who asked (D-456)', async () => {
    const id = newId();
    await prisma.projectJoinRequest.create({
      data: {
        id,
        projectId,
        userId: other,
        roleTitle: 'Engineer',
        message: 'Pay me first',
        createdAt: now,
      },
    });
    const message = moderationTarget('join_request_message');
    expect(await message.facts(id)).toEqual({ ownerId: other, status: 'visible' });
    expect(await message.canReport(member(author), id)).toBe(true); // the owner decides
    expect(await message.canReport(member(other), id)).toBe(false);

    await prisma.projectJoinRequest.update({
      where: { id },
      data: { status: 'declined', declineNote: 'Not you', respondedAt: now, respondedBy: author },
    });
    const declineNote = moderationTarget('join_request_decline_note');
    expect(await declineNote.facts(id)).toEqual({ ownerId: author, status: 'visible' });
    expect(await declineNote.canReport(member(other), id)).toBe(true);
    expect(await declineNote.canReport(member(author), id)).toBe(false);
  });

  it('an opportunity: no owner (A-3); hiding uses the P1.10 hidden flag and event', async () => {
    const id = newId();
    await prisma.opportunity.create({
      data: {
        id,
        title: 'Green Seed Grant',
        organizationName: 'Example Foundation',
        type: 'grant',
        sourceUrl: 'https://example.org/calls/green',
        sourceUrlNormalized: 'https://example.org/calls/green',
        status: 'open',
        isRolling: true,
        lastCheckedAt: now,
        lastCheckedBy: author,
        createdBy: author,
        updatedBy: author,
        createdAt: now,
      },
    });
    const listing = moderationTarget('opportunity');
    expect(await listing.facts(id)).toEqual({ ownerId: null, status: 'visible' });
    expect(await listing.canReport(member(other), id)).toBe(true);
    expect((await listing.snapshot(id))?.links).toEqual(['https://example.org/calls/green']);
    await container.tx.run((tx) => listing.setStatus!(tx, id, hide));
    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id } })).toMatchObject({
      hidden: true,
      hiddenReason: 'Spam',
      hiddenBy: 'mod',
    });
    expect(await prisma.outboxEvent.count({ where: { type: 'OpportunityHiddenChanged' } })).toBe(1);
    expect(await listing.canReport(member(other), id)).toBe(false);
  });
});

describe('holds (D-457)', () => {
  it('an open case holds the item; a resolved one does not', async () => {
    const holds = moderationHolds(container);
    expect(await holds.hasOpenCase('project', projectId)).toBe(false);
    const caseId = newId();
    await prisma.moderationCase.create({
      data: {
        id: caseId,
        targetType: 'project',
        targetId: projectId,
        queue: 'moderation',
        openedAt: now,
        activeKey: `project:${projectId}`,
      },
    });
    expect(await holds.hasOpenCase('project', projectId)).toBe(true);
    await prisma.moderationCase.update({
      where: { id: caseId },
      data: { status: 'resolved', resolvedAt: now, activeKey: null },
    });
    expect(await holds.hasOpenCase('project', projectId)).toBe(false);
  });
});
