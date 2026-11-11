import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.6-S05 (PRJ-01, PRJ-06, PRJ-07, D-c, D-d, D-295, D-302 A-4): publishing, the IP notice
// acceptance, changing visibility and unpublishing.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let member: Client;
let id: string;

const post = (path: string, body: object = {}, client = owner) =>
  client.agent.post(`/api/v1/projects/${id}/${path}`).set('X-CSRF-Token', client.csrf).send(body);
const setVisibility = (body: object, client = owner) =>
  client.agent.put(`/api/v1/projects/${id}/visibility`).set('X-CSRF-Token', client.csrf).send(body);
const acks = () => prisma.projectIpAck.findMany({ where: { projectId: id } });
async function ipNoticeVersion(version: string) {
  await prisma.legalDocument.create({
    data: {
      id: newId(),
      type: 'ip_notice',
      version,
      locale: 'en',
      url: `/legal/ip/${version}`,
      publishedAt: new Date(Date.now() + Number(version) * 1000),
    },
  });
}

beforeEach(async () => {
  await truncateAll(prisma);
  await ipNoticeVersion('0');
  owner = await signInAs(app, container, await createVerifiedUser(container));
  member = await signInAs(app, container, await createVerifiedUser(container));
  id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id;
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-06, PRJ-07] publishing', () => {
  it('needs a chosen level; Private and Invited need no acceptance', async () => {
    await post('publish', {}).expect(422);
    const res = await post('publish', { visibility: 'invited' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'published', visibility: 'invited' });
    expect(await acks()).toEqual([]);
    expect((await post('publish', { visibility: 'private' }).expect(409)).body.error.code).toBe(
      'ALREADY_PUBLISHED',
    );
  });

  it('Members and Public summary need the IP notice accepted, recorded with its version', async () => {
    const res = await post('publish', { visibility: 'members' }).expect(422);
    expect(res.body.error).toMatchObject({
      code: 'IP_NOTICE_REQUIRED',
      details: { noticeVersion: '0' },
    });
    await post('publish', { visibility: 'members', ipNoticeAcknowledged: true }).expect(200);
    expect(await acks()).toMatchObject([
      { visibility: 'members', noticeVersion: '0', userId: owner.user.id },
    ]);
    // Same version: moving to Public summary needs no new acceptance.
    await setVisibility({ visibility: 'public_summary' }).expect(200);
    expect(await acks()).toHaveLength(1);
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectVisibilityChanged' } })).toBe(1);
  });

  it('[D-295] a new notice version asks again at the next change, not before', async () => {
    await post('publish', { visibility: 'members', ipNoticeAcknowledged: true }).expect(200);
    await ipNoticeVersion('1');
    // Still visible as before: nothing is asked until the level changes.
    await member.agent.get(`/api/v1/projects/${id}`).expect(200);
    await setVisibility({ visibility: 'private' }).expect(200);
    expect((await setVisibility({ visibility: 'members' }).expect(422)).body.error.details).toEqual(
      expect.objectContaining({ noticeVersion: '1' }),
    );
    await setVisibility({ visibility: 'members', ipNoticeAcknowledged: true }).expect(200);
    expect((await acks()).map((a) => a.noticeVersion).sort()).toEqual(['0', '1']);
  });

  it('[A-4] unpublishing makes a private draft but keeps the level', async () => {
    await post('publish', { visibility: 'members', ipNoticeAcknowledged: true }).expect(200);
    const res = await post('unpublish').expect(200);
    expect(res.body.data).toMatchObject({ status: 'draft', visibility: 'members' });
    await member.agent.get(`/api/v1/projects/${id}`).expect(404);
    expect((await setVisibility({ visibility: 'private' }).expect(409)).body.error.code).toBe(
      'PROJECT_NOT_PUBLISHED',
    );
    const publishedAt = (await prisma.project.findUniqueOrThrow({ where: { id } })).publishedAt;
    await post('publish', { visibility: 'members' }).expect(200); // same version: no new acceptance
    expect((await prisma.project.findUniqueOrThrow({ where: { id } })).publishedAt).toEqual(
      publishedAt,
    );
    expect(
      await prisma.projectRevision.count({
        where: { projectId: id, section: { in: ['publish', 'unpublish'] } },
      }),
    ).toBe(3);
  });

  it('[SEC-01] only the owner publishes; archived projects are read-only', async () => {
    await post('publish', { visibility: 'private' }, member).expect(404);
    await asVisitor(app)
      .post(`/api/v1/projects/${id}/publish`)
      .send({ visibility: 'private' })
      .expect((r) => expect([401, 403]).toContain(r.status));
    await prisma.project.update({ where: { id }, data: { status: 'archived' } });
    expect((await post('publish', { visibility: 'private' }).expect(409)).body.error.code).toBe(
      'PROJECT_ARCHIVED',
    );
  });
});
