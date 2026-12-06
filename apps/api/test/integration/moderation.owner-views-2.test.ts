import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { moderationTarget } from '../../src/modules/moderation/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S02c: what teams, owners, writers and others see of hidden and removed projects, profiles
// and notes (TRS-04; D-455, D-459, D-461, D-465 to D-467). Actions are seeded directly (S04
// brings the action services); status changes go through the module targets.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let other: Client;
let projectId: string;
const now = new Date();

async function act(
  targetType: string,
  targetId: string,
  status: 'hidden' | 'removed',
): Promise<string> {
  const actionId = newId();
  await prisma.moderationAction.create({
    data: {
      id: actionId,
      actorId: 'moderator',
      actorRole: 'moderator',
      action: status === 'hidden' ? 'hide_content' : 'remove_content',
      targetType,
      targetId,
      reason: 'Spam',
      reasonCode: 'spam',
      reasonCategory: 'spam_scams',
      createdAt: now,
    },
  });
  const target = moderationTarget(targetType as Parameters<typeof moderationTarget>[0]);
  await container.tx.run((tx) =>
    target.setStatus!(tx, targetId, {
      status,
      hiddenBy: 'moderation',
      actorId: 'm',
      reason: 'Spam',
    }),
  );
  return actionId;
}

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Owner' }),
  );
  other = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Other' }),
  );
  projectId = newId();
  await prisma.project.create({
    data: {
      id: projectId,
      ownerId: owner.user.id,
      title: 'Soil sensors',
      summary: 'Sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility: 'members',
      publishedAt: now,
      lastActivityAt: now,
      createdAt: now,
      updatedAt: now,
      members: { create: [{ userId: owner.user.id, permission: 'owner', joinedAt: now }] },
    },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('projects (D-459, D-465, D-466)', () => {
  it('hidden: the team sees it with the notice; others get "not found"', async () => {
    const actionId = await act('project', projectId, 'hidden');
    const mine = await owner.agent.get(`/api/v1/projects/${projectId}`).expect(200);
    expect(mine.body.data.access).toBe('full');
    expect(mine.body.data.moderation).toEqual({ state: 'hidden', reasonCode: 'spam', actionId });
    await other.agent.get(`/api/v1/projects/${projectId}`).expect(404);
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectUpdated' } })).toBe(1);
  });

  it('removed: the team gets only the title and notice; every other page is closed; the owner may delete', async () => {
    await act('project', projectId, 'removed');
    const mine = await owner.agent.get(`/api/v1/projects/${projectId}`).expect(200);
    expect(mine.body.data).toEqual({
      access: 'removed',
      id: projectId,
      title: 'Soil sensors',
      moderation: expect.objectContaining({ state: 'removed' }),
    });
    await other.agent.get(`/api/v1/projects/${projectId}`).expect(404);
    await owner.agent.get(`/api/v1/projects/${projectId}/updates`).expect(404);
    await owner.agent.get(`/api/v1/projects/${projectId}/join-requests?status=pending`).expect(404);
    await owner.agent
      .delete(`/api/v1/projects/${projectId}`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ confirmTitle: 'Soil sensors' })
      .expect(204);
  });
});

describe('profiles (D-465 to D-467)', () => {
  it('hidden: the owner sees and edits it with the notice; others get "not found"; out of search', async () => {
    await prisma.profile.update({
      where: { userId: owner.user.id },
      data: { headline: 'Founder' },
    });
    await act('profile', owner.user.id, 'hidden');
    const mine = await owner.agent.get('/api/v1/me/profile').expect(200);
    expect(mine.body.data).toMatchObject({ headline: 'Founder', moderation: { state: 'hidden' } });
    await other.agent.get(`/api/v1/profiles/${owner.user.id}`).expect(404);
    await owner.agent
      .patch('/api/v1/me/profile')
      .set('X-CSRF-Token', owner.csrf)
      .send({ headline: 'Farmer' })
      .expect(200);
    expect(
      (await prisma.profile.findUniqueOrThrow({ where: { userId: owner.user.id } }))
        .moderationStatus,
    ).toBe('hidden');
    expect(await prisma.outboxEvent.count({ where: { type: 'ProfileUpdated' } })).toBeGreaterThan(
      0,
    );
  });

  it('removed: the owner sees only their name and the notice, and cannot edit', async () => {
    await prisma.profile.update({
      where: { userId: owner.user.id },
      data: { headline: 'Founder' },
    });
    await act('profile', owner.user.id, 'removed');
    const mine = await owner.agent.get('/api/v1/me/profile').expect(200);
    expect(mine.body.data).toMatchObject({
      displayName: 'Owner',
      headline: null,
      skills: [],
      moderation: { state: 'removed', reasonCode: 'spam' },
    });
    const refused = await owner.agent
      .patch('/api/v1/me/profile')
      .set('X-CSRF-Token', owner.csrf)
      .send({ headline: 'Farmer' })
      .expect(409);
    expect(refused.body.error.code).toBe('REMOVED_BY_MODERATORS');
  });
});

describe('notes (D-455, D-461)', () => {
  it('a hidden connection note: the recipient sees the request without it; the writer sees the notice', async () => {
    const id = newId();
    await prisma.connection.create({
      data: {
        id,
        requesterId: owner.user.id,
        addresseeId: other.user.id,
        pairKey: [owner.user.id, other.user.id].sort().join(':'),
        note: 'Buy my course',
        status: 'pending',
        createdAt: now,
      },
    });
    await act('connection_request_note', id, 'hidden');
    const incoming = await other.agent
      .get('/api/v1/connections/requests?direction=incoming')
      .expect(200);
    expect(incoming.body.data[0]).toMatchObject({ id, note: null });
    expect(incoming.body.data[0].noteModeration).toBeUndefined();
    const outgoing = await owner.agent
      .get('/api/v1/connections/requests?direction=outgoing')
      .expect(200);
    expect(outgoing.body.data[0]).toMatchObject({
      id,
      note: 'Buy my course',
      noteModeration: { state: 'hidden', reasonCode: 'spam' },
    });
  });

  it('a hidden join-request message and decline note are no longer shown', async () => {
    const id = newId();
    await prisma.projectJoinRequest.create({
      data: {
        id,
        projectId,
        userId: other.user.id,
        roleTitle: 'Engineer',
        message: 'Pay me',
        createdAt: now,
      },
    });
    await act('join_request_message', id, 'hidden');
    const list = await owner.agent
      .get(`/api/v1/projects/${projectId}/join-requests?status=pending`)
      .expect(200);
    expect(list.body.data[0]).toMatchObject({ id, message: null });

    await prisma.projectJoinRequest.update({
      where: { id },
      data: {
        status: 'declined',
        declineNote: 'Not you',
        respondedAt: now,
        respondedBy: owner.user.id,
      },
    });
    const before = await other.agent
      .get(`/api/v1/projects/${projectId}/my-join-status`)
      .expect(200);
    expect(before.body.data.declineNote).toBe('Not you');
    await act('join_request_decline_note', id, 'hidden');
    const after = await other.agent.get(`/api/v1/projects/${projectId}/my-join-status`).expect(200);
    expect(after.body.data.declineNote).toBeNull();
  });
});
