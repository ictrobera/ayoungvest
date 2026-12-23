import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp, linkSecondsLeft } from '../helpers/disk-storage.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S04b: the queues and the case view (TRS-04, D-g, D-480).
const { app, container, clock, close } = await buildDiskTestApp({
  jobScope: `test-${randomUUID()}`,
});
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
type Role = 'member' | 'curator' | 'moderator' | 'admin';

async function client(...roles: Role[]): Promise<Client> {
  const user = await createVerifiedUser(container, { roles: ['member', ...roles] });
  return signInAs(app, container, user);
}

async function seedPost(authorId: string) {
  const id = newId();
  await prisma.post.create({
    data: { id, authorId, body: 'Buy now', category: 'progress', createdAt: clock.now() },
  });
  return id;
}

async function seedListing() {
  const id = newId();
  const curator = (await createVerifiedUser(container)).id;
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
      verificationStatus: 'verified',
      lastCheckedAt: clock.now(),
      lastCheckedBy: curator,
      createdBy: curator,
      updatedBy: curator,
      createdAt: clock.now(),
    },
  });
  return id;
}

const report = async (targetType: string, targetId: string, reason = 'spam') => {
  const c = await client();
  await c.agent
    .post('/api/v1/reports')
    .set('X-CSRF-Token', c.csrf)
    .send({ targetType, targetId, reason })
    .expect(201);
  return c;
};
const act = (c: Client, caseId: string, body: Record<string, unknown>) =>
  c.agent.post(`/api/v1/moderation/cases/${caseId}/actions`).set('X-CSRF-Token', c.csrf).send(body);

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
});
afterAll(() => close());

describe('[TRS-04] the queues', () => {
  it('members get 403; a curator may not open the moderation queue', async () => {
    await (await client()).agent.get('/api/v1/moderation/cases').expect(403);
    const curator = await client('curator');
    await curator.agent.get('/api/v1/moderation/cases?queue=moderation').expect(403);
  });

  it('urgent first; reporter IDs for moderators only; curators see only curation', async () => {
    const owner = await createVerifiedUser(container, { displayName: 'Abebe Kebede' });
    await report('post', await seedPost(owner.id));
    const urgentPost = await seedPost(owner.id);
    await report('post', urgentPost, 'scam_fraud');
    const mod = await client('moderator');
    const list = await mod.agent.get('/api/v1/moderation/cases').expect(200);
    expect(list.body.data[0]).toMatchObject({
      targetId: urgentPost,
      urgent: true,
      owner: { id: owner.id, displayName: 'Abebe Kebede', role: 'member', status: 'active' },
    });
    expect(list.body.data[0].reports[0].reporterId).toEqual(expect.any(String));
    await report('opportunity', await seedListing());
    const curation = await (await client('curator')).agent.get('/api/v1/moderation/cases');
    expect(curation.body.data).toHaveLength(1);
    expect(curation.body.data[0].reports[0].reporterId).toBeUndefined();
  });

  it('a page cursor; status=resolved lists closed cases newest first (D-480)', async () => {
    const owner = await createVerifiedUser(container);
    const mod = await client('moderator');
    for (let i = 0; i < 3; i++) await report('post', await seedPost(owner.id));
    const first = await mod.agent.get('/api/v1/moderation/cases?limit=2').expect(200);
    expect(first.body.data).toHaveLength(2);
    const second = await mod.agent
      .get(`/api/v1/moderation/cases?limit=2&cursor=${first.body.nextCursor}`)
      .expect(200);
    expect(second.body).toMatchObject({ nextCursor: null });
    expect(second.body.data).toHaveLength(1);
    const ids = [...first.body.data, ...second.body.data].map((c: { id: string }) => c.id);
    for (const id of ids) {
      clock.set(new Date(clock.now().getTime() + 1_000));
      await act(mod, id, { action: 'dismiss', reason: 'Not a violation' }).expect(201);
    }
    const closed = await mod.agent.get('/api/v1/moderation/cases?status=resolved').expect(200);
    expect(closed.body.data.map((c: { id: string }) => c.id)).toEqual([...ids].reverse());
    expect((await mod.agent.get('/api/v1/moderation/cases').expect(200)).body.data).toEqual([]);
  });
});

describe('[TRS-04] the case view', () => {
  it('snapshots with 5-minute evidence links, history, warnings and the suggestion; audited', async () => {
    const owner = await createVerifiedUser(container);
    const mod = await client('moderator');
    for (let i = 0; i < 3; i++) {
      await report('post', await seedPost(owner.id));
      const open = await prisma.moderationCase.findFirstOrThrow({ where: { status: 'open' } });
      await act(mod, open.id, {
        action: 'warn_user',
        reason: 'Spam again',
        reasonCode: 'spam',
      }).expect(201);
    }
    await report('post', await seedPost(owner.id));
    const open = await prisma.moderationCase.findFirstOrThrow({ where: { status: 'open' } });
    await prisma.caseSnapshot.updateMany({
      where: { caseId: open.id },
      data: { images: [`evidence/${open.id}-s-0`] },
    });
    const detail = await mod.agent.get(`/api/v1/moderation/cases/${open.id}`).expect(200);
    expect(detail.body.data).toMatchObject({
      warnings: 3,
      suggestSuspension: true,
      revisionsHref: expect.stringContaining('/revisions'),
      history: [{ group: 'spam_scams' }],
    });
    expect(detail.body.data.history[0].actions).toHaveLength(3);
    const [snapshot] = detail.body.data.snapshots;
    expect(snapshot.images[0]).toContain('/files/private/evidence/');
    expect(linkSecondsLeft(snapshot.images[0]!)).toBeGreaterThan(290);
    expect(linkSecondsLeft(snapshot.images[0]!)).toBeLessThanOrEqual(300);
    expect(await prisma.auditEvent.count({ where: { action: 'moderation.case.view' } })).toBe(1);
    const curator = await client('curator');
    await curator.agent.get(`/api/v1/moderation/cases/${open.id}`).expect(404);
  });
});

describe('a person’s moderation overview (S09b, D-507)', () => {
  it('state, actions newest first and the cases about their items; moderators and admins only', async () => {
    const owner = await createVerifiedUser(container);
    const mod = await client('moderator');
    await report('post', await seedPost(owner.id));
    const open = await prisma.moderationCase.findFirstOrThrow();
    await act(mod, open.id, {
      action: 'warn_user',
      reason: 'Spam again',
      reasonCode: 'spam',
    }).expect(201);
    await prisma.userSearchRestriction.create({
      data: {
        userId: owner.id,
        until: new Date(clock.now().getTime() + 86_400_000),
        reason: 'Scraping',
        createdBy: 'admin',
        createdAt: clock.now(),
      },
    });
    const res = await mod.agent.get(`/api/v1/moderation/users/${owner.id}`).expect(200);
    expect(res.body.data).toMatchObject({
      status: 'active',
      suspendedUntil: null,
      searchRestrictedUntil: expect.any(String),
      actions: [{ action: 'warn_user', reasonCode: 'spam', caseId: open.id, targetType: 'post' }],
      cases: [{ id: open.id, status: 'resolved', reportCount: 1 }],
    });
    await (await client('curator')).agent.get(`/api/v1/moderation/users/${owner.id}`).expect(403);
    await mod.agent.get(`/api/v1/moderation/users/${randomUUID()}`).expect(404);
  });
});
