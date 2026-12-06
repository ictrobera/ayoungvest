import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { hashAppealToken } from '../../src/modules/moderation/infrastructure/prisma-appeal-links.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S06a: making an appeal (TRS-05; D-e, D-491): signed in or with the single-use link token,
// once per action, within 30 days; the page shows the reviewed version of hidden content.
const { app, container, clock } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const DAY = 86_400_000;
const message = 'Please look again, this was a mistake.';

const client = async (roles: ('member' | 'moderator')[] = ['member']) =>
  signInAs(app, container, await createVerifiedUser(container, { roles }));
const post = (c: Client, body: object) =>
  c.agent.post('/api/v1/appeals').set('X-CSRF-Token', c.csrf).send(body);

/** A post by `owner`, reported and then hidden or dismissed by a moderator. */
async function decided(owner: Client, action: 'hide_content' | 'dismiss') {
  const postId = newId();
  await prisma.post.create({
    data: {
      id: postId,
      authorId: owner.user.id,
      body: 'Buy now',
      category: 'progress',
      createdAt: clock.now(),
    },
  });
  const reporter = await client();
  await reporter.agent
    .post('/api/v1/reports')
    .set('X-CSRF-Token', reporter.csrf)
    .send({ targetType: 'post', targetId: postId, reason: 'spam' })
    .expect(201);
  const { id } = await prisma.moderationCase.findFirstOrThrow({ where: { targetId: postId } });
  const mod = await client(['member', 'moderator']);
  const res = await mod.agent
    .post(`/api/v1/moderation/cases/${id}/actions`)
    .set('X-CSRF-Token', mod.csrf)
    .send({ action, reason: 'Spam links', reasonCode: action === 'dismiss' ? null : 'spam' })
    .expect(201);
  return res.body.data.actionIds[0] as string;
}

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-05] signed in', () => {
  it('the owner sees the reviewed version, appeals once; nobody else sees it', async () => {
    const owner = await client();
    const actionId = await decided(owner, 'hide_content');
    const context = await owner.agent
      .get(`/api/v1/appeals/context?actionId=${actionId}`)
      .expect(200);
    expect(context.headers['cache-control']).toBe('no-store');
    expect(context.body.data).toMatchObject({
      action: 'hide_content',
      reasonCode: 'spam',
      eligible: true,
      refusal: null,
      snapshot: { text: 'Buy now' },
    });
    await (await client()).agent.get(`/api/v1/appeals/context?actionId=${actionId}`).expect(404);

    const res = await post(owner, { actionId, message }).expect(201);
    const appeal = await prisma.appeal.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(appeal).toMatchObject({ userId: owner.user.id, status: 'open' });
    expect(appeal.reviewDueAt.getTime() - appeal.createdAt.getTime()).toBe(7 * DAY);
    expect((await post(owner, { actionId, message }).expect(409)).body.error.code).toBe(
      'ALREADY_APPEALED',
    );
    expect(
      await prisma.auditEvent.findFirstOrThrow({ where: { action: 'moderation.appeal.create' } }),
    ).toMatchObject({
      actorRole: 'member',
    });
  });

  it('30 days only; a dismissal is not appealable', async () => {
    let owner = await client();
    const hidden = await decided(owner, 'hide_content');
    const dismissed = await decided(owner, 'dismiss');
    expect((await post(owner, { actionId: dismissed, message }).expect(422)).body.error.code).toBe(
      'NOT_APPEALABLE',
    );
    clock.set(new Date(clock.now().getTime() + 31 * DAY));
    owner = await signInAs(app, container, owner.user); // the old session has expired
    const late = await owner.agent.get(`/api/v1/appeals/context?actionId=${hidden}`).expect(200);
    expect(late.body.data).toMatchObject({ eligible: false, refusal: 'WINDOW_CLOSED' });
    expect((await post(owner, { actionId: hidden, message }).expect(410)).body.error.code).toBe(
      'APPEAL_WINDOW_CLOSED',
    );
  });
});

describe('[TRS-05] signed out, with the link token (D-e)', () => {
  it('a suspended person appeals once with the token; used or expired tokens are refused', async () => {
    const person = await client();
    const mod = await client(['member', 'moderator']);
    const res = await mod.agent
      .post(`/api/v1/moderation/users/${person.user.id}/actions`)
      .set('X-CSRF-Token', mod.csrf)
      .send({
        action: 'suspend_user',
        reason: 'Repeated scams',
        reasonCode: 'scam_fraud',
        until: new Date(clock.now().getTime() + 7 * DAY).toISOString(),
      })
      .expect(201);
    const actionId = res.body.data.actionIds[0] as string;
    const token = (expires: number) => {
      const raw = randomUUID() + randomUUID();
      return prisma.appealToken
        .create({
          data: {
            id: newId(),
            actionId,
            tokenHash: hashAppealToken(raw),
            expiresAt: new Date(clock.now().getTime() + expires),
          },
        })
        .then(() => raw);
    };
    const expired = await token(-1_000);
    const raw = await token(30 * DAY);
    const visitor = () => request(app).post('/api/v1/appeals');
    expect((await visitor().send({ token: expired, message }).expect(422)).body.error.code).toBe(
      'TOKEN_INVALID',
    );
    const context = await request(app).get(`/api/v1/appeals/context?token=${raw}`).expect(200);
    expect(context.body.data).toMatchObject({
      action: 'suspend_user',
      eligible: true,
      snapshot: null,
    });
    await visitor().send({ token: raw, message }).expect(201);
    await visitor().send({ token: raw, message }).expect(422);
    expect(await prisma.appeal.count({ where: { actionId, userId: person.user.id } })).toBe(1);
  });
});
